import { jest } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  availabilityOverride: {
    findMany: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    updateMany: jest.fn() as jest.Mock<any>,
  },
  trainingAppointment: {
    findMany: jest.fn() as jest.Mock<any>,
  },
  bookingRequest: {
    findMany: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  drivingInstructor: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  account: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock push notification service
jest.unstable_mockModule("@/services/push-notification-service.js", () => ({
  __esModule: true,
  sendPushNotification: jest.fn().mockResolvedValue(undefined),
  notificationTemplates: {
    bookingRejected: jest.fn().mockReturnValue({
      title: "Buchung abgelehnt",
      body: "Ihre Buchungsanfrage wurde abgelehnt.",
    }),
  },
}));

// Mock booking notification helper
jest.unstable_mockModule("@/services/booking-notification-helper.js", () => ({
  __esModule: true,
  createBookingRejectedNotification: jest.fn().mockResolvedValue(undefined),
}));

// Import service after mocking
const {
  getOverrides,
  getOverrideById,
  createOverride,
  updateOverride,
  deleteOverride,
  deleteOverridesForDateRange,
  getBlockOverrides,
  getBlockOverridesWithReasons,
  getAdditionOverrides,
  getTimeSlotBlocks,
  getLessonTypeRestrictions,
  isTimeSlotBlockReason,
  isScheduleAdjustmentReason,
  isLessonTypeRestrictionReason,
  isFullDayBlockReason,
  getBlockReasonCategory,
  checkConflictsForDates,
  checkConflictsForTimeSlot,
} = await import("../../../../../src/services/db/fahrschule/availabilityOverride.js");

describe("Availability Override Service Tests", () => {
  const instructorId = "instructor-1";
  const testDate = new Date("2024-06-15");

  const mockOverride = {
    id: "override-1",
    instructor_id: instructorId,
    date: testDate,
    type: "BLOCK",
    block_reason: "VACATION",
    from_time: null,
    till_time: null,
    reason: null,
    created_at: new Date(),
    updated_at: new Date(),
    deleted_at: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getOverrides", () => {
    it("should return overrides within date range", async () => {
      const overrides = [mockOverride, { ...mockOverride, id: "override-2" }];
      mockPrisma.availabilityOverride.findMany.mockResolvedValue(overrides);

      const startDate = new Date("2024-06-01");
      const endDate = new Date("2024-06-30");

      const result = await getOverrides(instructorId, startDate, endDate);

      expect(mockPrisma.availabilityOverride.findMany).toHaveBeenCalledWith({
        where: {
          instructor_id: instructorId,
          deleted_at: null,
          date: {
            gte: startDate,
            lte: endDate,
          },
        },
        orderBy: [{ date: "asc" }, { from_time: "asc" }],
      });
      expect(result).toHaveLength(2);
    });

    it("should return empty array when no overrides exist", async () => {
      mockPrisma.availabilityOverride.findMany.mockResolvedValue([]);

      const result = await getOverrides(instructorId, new Date(), new Date());

      expect(result).toEqual([]);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        availabilityOverride: {
          findMany: jest.fn().mockResolvedValue([mockOverride]),
        },
      };

      const result = await getOverrides(
        instructorId,
        new Date(),
        new Date(),
        txClient as any
      );

      expect(txClient.availabilityOverride.findMany).toHaveBeenCalled();
      expect(mockPrisma.availabilityOverride.findMany).not.toHaveBeenCalled();
      expect(result).toHaveLength(1);
    });
  });

  describe("getOverrideById", () => {
    it("should return a single override by ID", async () => {
      mockPrisma.availabilityOverride.findFirst.mockResolvedValue(mockOverride);

      const result = await getOverrideById("override-1");

      expect(mockPrisma.availabilityOverride.findFirst).toHaveBeenCalledWith({
        where: {
          id: "override-1",
          deleted_at: null,
        },
      });
      expect(result).toEqual(mockOverride);
    });

    it("should return null when override not found", async () => {
      mockPrisma.availabilityOverride.findFirst.mockResolvedValue(null);

      const result = await getOverrideById("nonexistent");

      expect(result).toBeNull();
    });
  });

  describe("createOverride", () => {
    it("should create a new BLOCK override", async () => {
      mockPrisma.availabilityOverride.findFirst.mockResolvedValue(null); // No existing override
      mockPrisma.availabilityOverride.updateMany.mockResolvedValue({ count: 0 }); // No additions to delete
      mockPrisma.availabilityOverride.create.mockResolvedValue(mockOverride);
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]); // No pending requests

      const result = await createOverride({
        instructor_id: instructorId,
        date: testDate,
        type: "BLOCK",
        block_reason: "VACATION",
      });

      expect(mockPrisma.availabilityOverride.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          instructor_id: instructorId,
          date: testDate,
          type: "BLOCK",
          block_reason: "VACATION",
        }),
      });
      expect(result).toEqual(mockOverride);
    });

    it("should create an ADDITION override with time range", async () => {
      const additionOverride = {
        ...mockOverride,
        type: "ADDITION",
        block_reason: null,
        from_time: "18:00",
        till_time: "20:00",
      };
      mockPrisma.availabilityOverride.findFirst.mockResolvedValue(null);
      mockPrisma.availabilityOverride.create.mockResolvedValue(additionOverride);

      const result = await createOverride({
        instructor_id: instructorId,
        date: testDate,
        type: "ADDITION",
        from_time: "18:00",
        till_time: "20:00",
      });

      expect(result.type).toBe("ADDITION");
      expect(result.from_time).toBe("18:00");
    });

    it("should throw error when ADDITION type missing time range", async () => {
      await expect(
        createOverride({
          instructor_id: instructorId,
          date: testDate,
          type: "ADDITION",
          // Missing from_time and till_time
        })
      ).rejects.toThrow("from_time and till_time are required for ADDITION type overrides");
    });

    it("should throw error when OTHER block_reason missing custom reason", async () => {
      await expect(
        createOverride({
          instructor_id: instructorId,
          date: testDate,
          type: "BLOCK",
          block_reason: "OTHER",
          // Missing reason text
        })
      ).rejects.toThrow("Custom reason text is required when block_reason is OTHER");
    });

    it("should throw error when BLOCK already exists for date", async () => {
      mockPrisma.availabilityOverride.findFirst.mockResolvedValue(mockOverride);

      await expect(
        createOverride({
          instructor_id: instructorId,
          date: testDate,
          type: "BLOCK",
          block_reason: "VACATION",
        })
      ).rejects.toThrow("A block override already exists for this date");
    });
  });

  describe("updateOverride", () => {
    it("should update an existing override", async () => {
      mockPrisma.availabilityOverride.findFirst.mockResolvedValue(mockOverride);
      mockPrisma.availabilityOverride.update.mockResolvedValue({
        ...mockOverride,
        block_reason: "SICK_LEAVE",
      });

      const result = await updateOverride("override-1", {
        block_reason: "SICK_LEAVE",
      });

      expect(mockPrisma.availabilityOverride.update).toHaveBeenCalledWith({
        where: { id: "override-1" },
        data: {
          block_reason: "SICK_LEAVE",
          updated_at: expect.any(Date),
        },
      });
      expect(result?.block_reason).toBe("SICK_LEAVE");
    });

    it("should return null when override not found", async () => {
      mockPrisma.availabilityOverride.findFirst.mockResolvedValue(null);

      const result = await updateOverride("nonexistent", {
        block_reason: "SICK_LEAVE",
      });

      expect(result).toBeNull();
      expect(mockPrisma.availabilityOverride.update).not.toHaveBeenCalled();
    });
  });

  describe("deleteOverride", () => {
    it("should soft delete an override", async () => {
      mockPrisma.availabilityOverride.findFirst.mockResolvedValue(mockOverride);
      mockPrisma.availabilityOverride.update.mockResolvedValue({
        ...mockOverride,
        deleted_at: new Date(),
      });

      const result = await deleteOverride("override-1");

      expect(mockPrisma.availabilityOverride.update).toHaveBeenCalledWith({
        where: { id: "override-1" },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result?.deleted_at).not.toBeNull();
    });

    it("should return null when override not found", async () => {
      mockPrisma.availabilityOverride.findFirst.mockResolvedValue(null);

      const result = await deleteOverride("nonexistent");

      expect(result).toBeNull();
    });
  });

  describe("deleteOverridesForDateRange", () => {
    it("should soft delete all overrides in date range", async () => {
      mockPrisma.availabilityOverride.updateMany.mockResolvedValue({ count: 5 });

      const startDate = new Date("2024-06-01");
      const endDate = new Date("2024-06-30");

      const result = await deleteOverridesForDateRange(
        instructorId,
        startDate,
        endDate
      );

      expect(mockPrisma.availabilityOverride.updateMany).toHaveBeenCalledWith({
        where: {
          instructor_id: instructorId,
          date: { gte: startDate, lte: endDate },
          deleted_at: null,
        },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result).toBe(5);
    });
  });

  describe("getBlockOverrides", () => {
    it("should return dates with BLOCK overrides", async () => {
      const blockDates = [
        { date: new Date("2024-06-10") },
        { date: new Date("2024-06-15") },
      ];
      mockPrisma.availabilityOverride.findMany.mockResolvedValue(blockDates);

      const dates = [new Date("2024-06-10"), new Date("2024-06-15")];
      const result = await getBlockOverrides(instructorId, dates);

      expect(mockPrisma.availabilityOverride.findMany).toHaveBeenCalledWith({
        where: {
          instructor_id: instructorId,
          type: "BLOCK",
          deleted_at: null,
          date: expect.any(Object),
        },
        select: { date: true },
      });
      expect(result).toHaveLength(2);
    });

    it("should return empty array for empty dates input", async () => {
      const result = await getBlockOverrides(instructorId, []);

      expect(result).toEqual([]);
      expect(mockPrisma.availabilityOverride.findMany).not.toHaveBeenCalled();
    });
  });

  describe("getBlockOverridesWithReasons", () => {
    it("should return block overrides with reasons", async () => {
      const blocksWithReasons = [
        { date: new Date("2024-06-10"), block_reason: "VACATION", reason: null },
        { date: new Date("2024-06-15"), block_reason: "OTHER", reason: "Doctor appointment" },
      ];
      mockPrisma.availabilityOverride.findMany.mockResolvedValue(blocksWithReasons);

      const dates = [new Date("2024-06-10"), new Date("2024-06-15")];
      const result = await getBlockOverridesWithReasons(instructorId, dates);

      expect(result).toHaveLength(2);
      expect(result[0].block_reason).toBe("VACATION");
      expect(result[1].reason).toBe("Doctor appointment");
    });
  });

  describe("getAdditionOverrides", () => {
    it("should return ADDITION type overrides in date range", async () => {
      const additions = [
        { ...mockOverride, type: "ADDITION", from_time: "18:00", till_time: "20:00" },
      ];
      mockPrisma.availabilityOverride.findMany.mockResolvedValue(additions);

      const startDate = new Date("2024-06-01");
      const endDate = new Date("2024-06-30");

      const result = await getAdditionOverrides(instructorId, startDate, endDate);

      expect(mockPrisma.availabilityOverride.findMany).toHaveBeenCalledWith({
        where: {
          instructor_id: instructorId,
          type: "ADDITION",
          deleted_at: null,
          date: { gte: startDate, lte: endDate },
        },
        orderBy: [{ date: "asc" }, { from_time: "asc" }],
      });
      expect(result).toHaveLength(1);
    });
  });

  describe("getTimeSlotBlocks", () => {
    it("should return time slot blocks (partial day blocks)", async () => {
      const timeSlotBlocks = [
        {
          date: new Date("2024-06-15"),
          from_time: "12:00",
          till_time: "13:00",
          block_reason: "LUNCH_BREAK",
          reason: null,
        },
      ];
      mockPrisma.availabilityOverride.findMany.mockResolvedValue(timeSlotBlocks);

      const startDate = new Date("2024-06-01");
      const endDate = new Date("2024-06-30");

      const result = await getTimeSlotBlocks(instructorId, startDate, endDate);

      expect(result).toHaveLength(1);
      expect(result[0].from_time).toBe("12:00");
      expect(result[0].till_time).toBe("13:00");
      expect(result[0].block_reason).toBe("LUNCH_BREAK");
    });
  });

  describe("getLessonTypeRestrictions", () => {
    it("should return lesson type restrictions for dates", async () => {
      const restrictions = [
        { date: new Date("2024-06-15"), block_reason: "VEHICLE_UNAVAILABLE", reason: null },
      ];
      mockPrisma.availabilityOverride.findMany.mockResolvedValue(restrictions);

      const dates = [new Date("2024-06-15")];
      const result = await getLessonTypeRestrictions(instructorId, dates);

      expect(result).toHaveLength(1);
      expect(result[0].block_reason).toBe("VEHICLE_UNAVAILABLE");
      expect(result[0].allowed_lesson_types).toContain("THEORY");
      expect(result[0].blocked_lesson_types).toContain("NORMAL");
    });

    it("should return empty array for empty dates input", async () => {
      const result = await getLessonTypeRestrictions(instructorId, []);

      expect(result).toEqual([]);
    });
  });

  describe("Block Reason Categorization Helpers", () => {
    describe("isTimeSlotBlockReason", () => {
      it("should return true for time slot block reasons", () => {
        expect(isTimeSlotBlockReason("LUNCH_BREAK")).toBe(true);
        expect(isTimeSlotBlockReason("APPOINTMENT")).toBe(true);
        expect(isTimeSlotBlockReason("BREAK")).toBe(true);
      });

      it("should return false for non-time-slot reasons", () => {
        expect(isTimeSlotBlockReason("VACATION")).toBe(false);
        expect(isTimeSlotBlockReason(null)).toBe(false);
      });
    });

    describe("isScheduleAdjustmentReason", () => {
      it("should return true for schedule adjustment reasons", () => {
        expect(isScheduleAdjustmentReason("LATE_START")).toBe(true);
        expect(isScheduleAdjustmentReason("EARLY_FINISH")).toBe(true);
      });

      it("should return false for other reasons", () => {
        expect(isScheduleAdjustmentReason("VACATION")).toBe(false);
        expect(isScheduleAdjustmentReason(null)).toBe(false);
      });
    });

    describe("isLessonTypeRestrictionReason", () => {
      it("should return true for lesson type restriction reasons", () => {
        expect(isLessonTypeRestrictionReason("VEHICLE_UNAVAILABLE")).toBe(true);
        expect(isLessonTypeRestrictionReason("THEORY_ONLY")).toBe(true);
      });

      it("should return false for other reasons", () => {
        expect(isLessonTypeRestrictionReason("VACATION")).toBe(false);
        expect(isLessonTypeRestrictionReason(null)).toBe(false);
      });
    });

    describe("isFullDayBlockReason", () => {
      it("should return true for full day block reasons", () => {
        expect(isFullDayBlockReason("VACATION")).toBe(true);
        expect(isFullDayBlockReason("SICK_LEAVE")).toBe(true);
        expect(isFullDayBlockReason("PUBLIC_HOLIDAY")).toBe(true);
        expect(isFullDayBlockReason("OTHER")).toBe(true);
      });

      it("should return false for partial day reasons", () => {
        expect(isFullDayBlockReason("LUNCH_BREAK")).toBe(false);
        expect(isFullDayBlockReason(null)).toBe(false);
      });
    });

    describe("getBlockReasonCategory", () => {
      it("should return correct category for each reason type", () => {
        expect(getBlockReasonCategory("VACATION")).toBe("full_day");
        expect(getBlockReasonCategory("LUNCH_BREAK")).toBe("time_slot");
        expect(getBlockReasonCategory("LATE_START")).toBe("schedule_adjustment");
        expect(getBlockReasonCategory("VEHICLE_UNAVAILABLE")).toBe("lesson_restriction");
        expect(getBlockReasonCategory(null)).toBeNull();
      });
    });
  });

  describe("checkConflictsForDates", () => {
    it("should detect appointments on specified dates", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([
        {
          id: "apt-1",
          start: new Date("2024-06-15T09:00:00"),
          end: new Date("2024-06-15T10:30:00"),
          type: "NORMAL",
          student: { first_name: "John", last_name: "Doe" },
        },
      ]);
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]);

      const dates = [new Date("2024-06-15")];
      const result = await checkConflictsForDates(instructorId, dates);

      expect(result.hasConflicts).toBe(true);
      expect(result.totalAppointments).toBe(1);
      expect(result.appointments).toHaveLength(1);
      expect(result.appointments[0].details[0].studentName).toBe("John Doe");
    });

    it("should detect pending booking requests on specified dates", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);
      mockPrisma.bookingRequest.findMany.mockResolvedValue([
        {
          student: { first_name: "Jane", last_name: "Smith" },
        },
      ]);

      const dates = [new Date("2024-06-15")];
      const result = await checkConflictsForDates(instructorId, dates);

      expect(result.hasConflicts).toBe(true);
      expect(result.totalPendingRequests).toBe(1);
    });

    it("should return no conflicts for empty dates", async () => {
      const result = await checkConflictsForDates(instructorId, []);

      expect(result.hasConflicts).toBe(false);
      expect(result.totalAppointments).toBe(0);
      expect(result.totalPendingRequests).toBe(0);
    });
  });

  describe("checkConflictsForTimeSlot", () => {
    it("should detect overlapping appointments in time slot", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([
        {
          id: "apt-1",
          start: new Date("2024-06-15T12:00:00"),
          end: new Date("2024-06-15T13:00:00"),
          type: "NORMAL",
          student: { first_name: "John", last_name: "Doe" },
        },
      ]);
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]);

      const result = await checkConflictsForTimeSlot(
        instructorId,
        new Date("2024-06-15"),
        "12:00",
        "13:00"
      );

      expect(result.hasConflicts).toBe(true);
      expect(result.totalAppointments).toBe(1);
    });

    it("should detect overlapping pending requests in time slot", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);
      mockPrisma.bookingRequest.findMany.mockResolvedValue([
        {
          id: "req-1",
          requested_start: new Date("2024-06-15T12:30:00"),
          requested_end: new Date("2024-06-15T14:00:00"),
          student: { first_name: "Jane", last_name: "Smith" },
        },
      ]);

      const result = await checkConflictsForTimeSlot(
        instructorId,
        new Date("2024-06-15"),
        "12:00",
        "13:00"
      );

      expect(result.hasConflicts).toBe(true);
      expect(result.totalPendingRequests).toBe(1);
    });

    it("should return no conflicts when slot is free", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]);

      const result = await checkConflictsForTimeSlot(
        instructorId,
        new Date("2024-06-15"),
        "12:00",
        "13:00"
      );

      expect(result.hasConflicts).toBe(false);
      expect(result.totalAppointments).toBe(0);
      expect(result.totalPendingRequests).toBe(0);
    });
  });
});
