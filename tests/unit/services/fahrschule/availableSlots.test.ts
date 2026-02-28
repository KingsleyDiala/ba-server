import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { format, addDays } from "date-fns";

import {
  getFutureMonday,
  getFutureTuesday,
  formatDateString,
  createDateTime,
  DEFAULT_INSTRUCTOR_ID,
  defaultBookingSettings,
  defaultMondayAvailability,
  createMockInstructor,
  resetMockIds,
} from "../../../fixtures/fahrschule.fixtures.js";

// ============= Module Mocks =============

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    drivingInstructor: {
      findUnique: jest.fn(),
    },
    trainingAppointment: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    bookingRequest: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
  },
}));

// Mock the availabilityOverride module
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/availabilityOverride.js",
  () => ({
    __esModule: true,
    getBlockOverrides: jest.fn(),
    getBlockOverridesWithReasons: jest.fn(),
    getAdditionOverrides: jest.fn(),
    getTimeSlotBlocks: jest.fn(),
    getScheduleAdjustments: jest.fn(),
    getLessonTypeRestrictions: jest.fn(),
    isLessonTypeRestrictionReason: jest.fn(),
  })
);

// Mock the instructorBookingSettings module
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/instructorBookingSettings.js",
  () => ({
    __esModule: true,
    getOrCreateSettings: jest.fn(),
  })
);

// Mock the companySettings module
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/companySettings.js",
  () => ({
    __esModule: true,
    getSchedulingDefaults: jest.fn().mockResolvedValue({
      slotIncrementMinutes: 15,
      lessonDurationMinutes: 45,
      defaultStartTime: "08:00",
      defaultEndTime: "16:30",
      bookingRequestExpiryHours: 24,
      bookingWindowDays: 14,
      minimumNoticeHours: 0,
    }),
  })
);

// ============= Test Suite =============

describe("AvailableSlots Service", () => {
  // Service and mock references
  let availableSlotsService: typeof import("../../../../src/services/db/fahrschule/availableSlots.js");
  let prisma: any;
  let getBlockOverrides: jest.Mock<any>;
  let getBlockOverridesWithReasons: jest.Mock<any>;
  let getAdditionOverrides: jest.Mock<any>;
  let getTimeSlotBlocks: jest.Mock<any>;
  let getScheduleAdjustments: jest.Mock<any>;
  let getLessonTypeRestrictions: jest.Mock<any>;
  let isLessonTypeRestrictionReason: jest.Mock<any>;
  let getOrCreateSettings: jest.Mock<any>;

  const instructorId = DEFAULT_INSTRUCTOR_ID;

  // ============= Helper Functions =============

  /**
   * Setup default mocks for a clean test environment
   */
  const setupDefaultMocks = () => {
    getOrCreateSettings.mockResolvedValue(defaultBookingSettings);
    getBlockOverrides.mockResolvedValue([]);
    getBlockOverridesWithReasons.mockResolvedValue([]);
    getAdditionOverrides.mockResolvedValue([]);
    getTimeSlotBlocks.mockResolvedValue([]);
    getScheduleAdjustments.mockResolvedValue([]);
    getLessonTypeRestrictions.mockResolvedValue([]);
    isLessonTypeRestrictionReason.mockReturnValue(false);
    prisma.trainingAppointment.findMany.mockResolvedValue([]);
    prisma.bookingRequest.findMany.mockResolvedValue([]);
  };

  /**
   * Setup instructor with availability
   */
  const setupInstructorWithAvailability = (availability = defaultMondayAvailability) => {
    prisma.drivingInstructor.findUnique.mockResolvedValue(
      createMockInstructor({ id: instructorId, availability })
    );
  };

  /**
   * Setup instructor with no availability
   */
  const setupInstructorWithNoAvailability = () => {
    prisma.drivingInstructor.findUnique.mockResolvedValue(
      createMockInstructor({ id: instructorId, availability: [] })
    );
  };

  // ============= Setup =============

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;

    const overrideModule = await import(
      "../../../../src/services/db/fahrschule/availabilityOverride.js"
    );
    getBlockOverrides = overrideModule.getBlockOverrides as jest.Mock<any>;
    getBlockOverridesWithReasons = overrideModule.getBlockOverridesWithReasons as jest.Mock<any>;
    getAdditionOverrides = overrideModule.getAdditionOverrides as jest.Mock<any>;
    getTimeSlotBlocks = overrideModule.getTimeSlotBlocks as jest.Mock<any>;
    getScheduleAdjustments = overrideModule.getScheduleAdjustments as jest.Mock<any>;
    getLessonTypeRestrictions = overrideModule.getLessonTypeRestrictions as jest.Mock<any>;
    isLessonTypeRestrictionReason = overrideModule.isLessonTypeRestrictionReason as jest.Mock<any>;

    const settingsModule = await import(
      "../../../../src/services/db/fahrschule/instructorBookingSettings.js"
    );
    getOrCreateSettings = settingsModule.getOrCreateSettings as jest.Mock<any>;

    availableSlotsService = await import(
      "../../../../src/services/db/fahrschule/availableSlots.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    resetMockIds();
    setupDefaultMocks();
  });

  // ============= getAvailableSlotsForDate Tests =============

  describe("getAvailableSlotsForDate", () => {
    describe("blocked days", () => {
      it("should return empty array for blocked day", async () => {
        const testDate = addDays(new Date(), 1);
        getBlockOverridesWithReasons.mockResolvedValue([
          { date: testDate, block_reason: "VACATION", reason: null },
        ]);

        const result = await availableSlotsService.getAvailableSlotsForDate(instructorId, testDate);

        expect(result).toEqual([]);
      });
    });

    describe("no availability configured", () => {
      it("should return empty array when instructor has no availability", async () => {
        const testDate = addDays(new Date(), 1);
        setupInstructorWithNoAvailability();

        const result = await availableSlotsService.getAvailableSlotsForDate(instructorId, testDate);

        expect(result).toEqual([]);
      });
    });

    describe("slot generation", () => {
      it("should generate 15-minute slots based on availability", async () => {
        const testDate = getFutureMonday();
        setupInstructorWithAvailability();

        const result = await availableSlotsService.getAvailableSlotsForDate(instructorId, testDate);

        // 09:00 to 12:00 = 3 hours = 12 slots of 15 minutes each
        expect(result.length).toBe(12);
        expect(result[0].time).toBe("09:00");
        expect(result[11].time).toBe("11:45");
      });
    });

    describe("appointment conflicts", () => {
      it("should mark slots as booked when appointment exists", async () => {
        const testDate = getFutureMonday();
        const appointmentStart = createDateTime(testDate, "10:00");
        const appointmentEnd = createDateTime(testDate, "10:45");

        setupInstructorWithAvailability();
        prisma.trainingAppointment.findMany.mockResolvedValue([
          { start: appointmentStart, end: appointmentEnd },
        ]);

        const result = await availableSlotsService.getAvailableSlotsForDate(instructorId, testDate);

        const bookedSlots = result.filter((s) => s.reason === "booked");
        expect(bookedSlots.length).toBeGreaterThan(0);
      });
    });

    describe("pending request conflicts", () => {
      it("should mark slots as pending when booking request exists", async () => {
        const testDate = getFutureMonday();
        const requestStart = createDateTime(testDate, "11:00");
        const requestEnd = createDateTime(testDate, "11:45");

        setupInstructorWithAvailability();
        prisma.bookingRequest.findMany.mockResolvedValue([
          { requested_start: requestStart, requested_end: requestEnd },
        ]);

        const result = await availableSlotsService.getAvailableSlotsForDate(instructorId, testDate);

        const pendingSlots = result.filter((s) => s.reason === "pending_request");
        expect(pendingSlots.length).toBeGreaterThan(0);
      });
    });

    describe("addition overrides", () => {
      it("should include addition override slots", async () => {
        const testDate = getFutureTuesday(); // Tuesday - no regular availability
        setupInstructorWithNoAvailability();

        getAdditionOverrides.mockResolvedValue([
          {
            date: testDate,
            type: "ADDITION",
            from_time: "14:00",
            till_time: "16:00",
          },
        ]);

        const result = await availableSlotsService.getAvailableSlotsForDate(instructorId, testDate);

        // 14:00 to 16:00 = 2 hours = 8 slots
        expect(result.length).toBe(8);
        expect(result[0].time).toBe("14:00");
      });
    });

    describe("time slot blocks", () => {
      it("should mark slots as blocked for LUNCH_BREAK", async () => {
        const testDate = getFutureMonday();
        setupInstructorWithAvailability();

        getTimeSlotBlocks.mockResolvedValue([
          {
            date: testDate,
            from_time: "10:00",
            till_time: "10:30",
            block_reason: "LUNCH_BREAK",
            reason: null,
          },
        ]);

        const result = await availableSlotsService.getAvailableSlotsForDate(instructorId, testDate);

        const blockedSlots = result.filter((s) => s.reason === "blocked");
        expect(blockedSlots.length).toBe(2);
        expect(blockedSlots.some((s) => s.time === "10:00")).toBe(true);
        expect(blockedSlots.some((s) => s.time === "10:15")).toBe(true);
      });

      it("should mark slots as blocked for APPOINTMENT", async () => {
        const testDate = getFutureMonday();
        setupInstructorWithAvailability();

        getTimeSlotBlocks.mockResolvedValue([
          {
            date: testDate,
            from_time: "11:00",
            till_time: "11:45",
            block_reason: "APPOINTMENT",
            reason: "Doctor appointment",
          },
        ]);

        const result = await availableSlotsService.getAvailableSlotsForDate(instructorId, testDate);

        const blockedSlots = result.filter((s) => s.reason === "blocked");
        expect(blockedSlots.length).toBe(3);
        expect(blockedSlots.some((s) => s.time === "11:00")).toBe(true);
        expect(blockedSlots.some((s) => s.time === "11:15")).toBe(true);
        expect(blockedSlots.some((s) => s.time === "11:30")).toBe(true);
      });

      it("should handle multiple time slot blocks on the same day", async () => {
        const testDate = getFutureMonday();
        setupInstructorWithAvailability();

        getTimeSlotBlocks.mockResolvedValue([
          {
            date: testDate,
            from_time: "09:30",
            till_time: "10:00",
            block_reason: "BREAK",
            reason: null,
          },
          {
            date: testDate,
            from_time: "11:00",
            till_time: "11:30",
            block_reason: "LUNCH_BREAK",
            reason: null,
          },
        ]);

        const result = await availableSlotsService.getAvailableSlotsForDate(instructorId, testDate);

        const blockedSlots = result.filter((s) => s.reason === "blocked");
        expect(blockedSlots.length).toBe(4);
      });
    });
  });

  // ============= getAvailableSlotsForRange Tests =============

  describe("getAvailableSlotsForRange", () => {
    describe("date range handling", () => {
      it("should return slots for multiple days", async () => {
        const startDate = addDays(new Date(), 1);
        const endDate = addDays(new Date(), 3);
        setupInstructorWithAvailability();

        const result = await availableSlotsService.getAvailableSlotsForRange(
          instructorId,
          startDate,
          endDate
        );

        expect(result.days.length).toBe(3);
        expect(result.days[0].date).toBeDefined();
        expect(result.days[0].slots).toBeDefined();
      });
    });

    describe("blocked days in range", () => {
      it("should mark blocked days correctly", async () => {
        const startDate = addDays(new Date(), 1);
        const endDate = addDays(new Date(), 3);
        const blockedDate = addDays(new Date(), 2);

        getBlockOverridesWithReasons.mockResolvedValue([
          { date: blockedDate, block_reason: "VACATION", reason: null },
        ]);
        setupInstructorWithNoAvailability();

        const result = await availableSlotsService.getAvailableSlotsForRange(
          instructorId,
          startDate,
          endDate
        );

        const blockedDay = result.days.find((d) => d.is_blocked);
        expect(blockedDay).toBeDefined();
        expect(blockedDay?.slots).toEqual([]);
      });
    });

    describe("booking window constraints", () => {
      it("should respect booking window from settings", async () => {
        const startDate = addDays(new Date(), 1);
        const endDate = addDays(new Date(), 30);

        getOrCreateSettings.mockResolvedValue({
          ...defaultBookingSettings,
          booking_window_days: 7,
        });
        setupInstructorWithNoAvailability();

        const result = await availableSlotsService.getAvailableSlotsForRange(
          instructorId,
          startDate,
          endDate
        );

        expect(result.days.length).toBeLessThanOrEqual(7);
      });
    });
  });

  // ============= isSlotAvailable Tests =============

  describe("isSlotAvailable", () => {
    describe("available slots", () => {
      it("should return available true for open slot", async () => {
        const startTime = addDays(new Date(), 2);
        startTime.setHours(10, 0, 0, 0);
        const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

        prisma.trainingAppointment.findFirst.mockResolvedValue(null);
        prisma.bookingRequest.findFirst.mockResolvedValue(null);

        const result = await availableSlotsService.isSlotAvailable(
          instructorId,
          startTime,
          endTime
        );

        expect(result.available).toBe(true);
      });
    });

    describe("blocked days", () => {
      it("should return unavailable for blocked day", async () => {
        const startTime = addDays(new Date(), 2);
        const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

        getBlockOverrides.mockResolvedValue([startTime]);

        const result = await availableSlotsService.isSlotAvailable(
          instructorId,
          startTime,
          endTime
        );

        expect(result.available).toBe(false);
        expect(result.reason).toMatch(/blocked/i);
      });
    });

    describe("appointment conflicts", () => {
      it("should return unavailable when appointment exists", async () => {
        const startTime = addDays(new Date(), 2);
        startTime.setHours(10, 0, 0, 0);
        const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

        prisma.trainingAppointment.findFirst.mockResolvedValue({ id: "apt-1" });

        const result = await availableSlotsService.isSlotAvailable(
          instructorId,
          startTime,
          endTime
        );

        expect(result.available).toBe(false);
        expect(result.reason).toMatch(/booked/i);
      });
    });

    describe("pending request conflicts", () => {
      it("should return unavailable when pending request exists", async () => {
        const startTime = addDays(new Date(), 2);
        startTime.setHours(10, 0, 0, 0);
        const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

        prisma.trainingAppointment.findFirst.mockResolvedValue(null);
        prisma.bookingRequest.findFirst.mockResolvedValue({ id: "req-1" });

        const result = await availableSlotsService.isSlotAvailable(
          instructorId,
          startTime,
          endTime
        );

        expect(result.available).toBe(false);
        expect(result.reason).toMatch(/pending/i);
      });
    });

    describe("time slot blocks", () => {
      it("should return unavailable when time slot block overlaps", async () => {
        const startTime = addDays(new Date(), 2);
        startTime.setHours(12, 0, 0, 0);
        const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

        prisma.trainingAppointment.findFirst.mockResolvedValue(null);
        prisma.bookingRequest.findFirst.mockResolvedValue(null);

        getTimeSlotBlocks.mockResolvedValue([
          {
            date: startTime,
            from_time: "12:00",
            till_time: "13:00",
            block_reason: "LUNCH_BREAK",
            reason: null,
          },
        ]);

        const result = await availableSlotsService.isSlotAvailable(
          instructorId,
          startTime,
          endTime
        );

        expect(result.available).toBe(false);
        expect(result.reason).toMatch(/blocked/i);
      });

      it("should return unavailable when time slot block partially overlaps", async () => {
        const startTime = addDays(new Date(), 2);
        startTime.setHours(10, 30, 0, 0);
        const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

        prisma.trainingAppointment.findFirst.mockResolvedValue(null);
        prisma.bookingRequest.findFirst.mockResolvedValue(null);

        getTimeSlotBlocks.mockResolvedValue([
          {
            date: startTime,
            from_time: "11:00",
            till_time: "11:30",
            block_reason: "APPOINTMENT",
            reason: "Doctor visit",
          },
        ]);

        const result = await availableSlotsService.isSlotAvailable(
          instructorId,
          startTime,
          endTime
        );

        expect(result.available).toBe(false);
        expect(result.reason).toMatch(/blocked/i);
      });

      it("should return available when time slot block does not overlap", async () => {
        const startTime = addDays(new Date(), 2);
        startTime.setHours(14, 0, 0, 0);
        const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

        prisma.trainingAppointment.findFirst.mockResolvedValue(null);
        prisma.bookingRequest.findFirst.mockResolvedValue(null);

        getTimeSlotBlocks.mockResolvedValue([
          {
            date: startTime,
            from_time: "12:00",
            till_time: "13:00",
            block_reason: "LUNCH_BREAK",
            reason: null,
          },
        ]);

        const result = await availableSlotsService.isSlotAvailable(
          instructorId,
          startTime,
          endTime
        );

        expect(result.available).toBe(true);
      });
    });

    describe("schedule adjustments", () => {
      it("should return unavailable for LATE_START adjustment", async () => {
        const startTime = addDays(new Date(), 2);
        startTime.setHours(9, 0, 0, 0);
        const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

        prisma.trainingAppointment.findFirst.mockResolvedValue(null);
        prisma.bookingRequest.findFirst.mockResolvedValue(null);

        getScheduleAdjustments.mockResolvedValue([
          {
            date: startTime,
            from_time: "08:00",
            till_time: "10:00",
            block_reason: "LATE_START",
            reason: "Doctor appointment",
          },
        ]);

        const result = await availableSlotsService.isSlotAvailable(
          instructorId,
          startTime,
          endTime
        );

        expect(result.available).toBe(false);
        expect(result.reason).toMatch(/schedule adjustment/i);
      });

      it("should return unavailable for EARLY_FINISH adjustment", async () => {
        const startTime = addDays(new Date(), 2);
        startTime.setHours(16, 0, 0, 0);
        const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

        prisma.trainingAppointment.findFirst.mockResolvedValue(null);
        prisma.bookingRequest.findFirst.mockResolvedValue(null);

        getScheduleAdjustments.mockResolvedValue([
          {
            date: startTime,
            from_time: "15:00",
            till_time: "18:00",
            block_reason: "EARLY_FINISH",
            reason: "Family event",
          },
        ]);

        const result = await availableSlotsService.isSlotAvailable(
          instructorId,
          startTime,
          endTime
        );

        expect(result.available).toBe(false);
        expect(result.reason).toMatch(/schedule adjustment/i);
      });

      it("should return available when schedule adjustment does not overlap", async () => {
        const startTime = addDays(new Date(), 2);
        startTime.setHours(11, 0, 0, 0);
        const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

        prisma.trainingAppointment.findFirst.mockResolvedValue(null);
        prisma.bookingRequest.findFirst.mockResolvedValue(null);

        getScheduleAdjustments.mockResolvedValue([
          {
            date: startTime,
            from_time: "08:00",
            till_time: "10:00",
            block_reason: "LATE_START",
            reason: null,
          },
        ]);

        const result = await availableSlotsService.isSlotAvailable(
          instructorId,
          startTime,
          endTime
        );

        expect(result.available).toBe(true);
      });
    });
  });

  // ============= isSlotAvailableForLessonType Tests =============

  describe("isSlotAvailableForLessonType", () => {
    const createTestSlotTimes = () => {
      const startTime = addDays(new Date(), 2);
      startTime.setHours(10, 0, 0, 0);
      const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);
      return { startTime, endTime };
    };

    beforeEach(() => {
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.bookingRequest.findFirst.mockResolvedValue(null);
    });

    describe("when no restrictions exist", () => {
      it("should return available for any lesson type", async () => {
        const { startTime, endTime } = createTestSlotTimes();
        getLessonTypeRestrictions.mockResolvedValue([]);

        const result = await availableSlotsService.isSlotAvailableForLessonType(
          instructorId,
          startTime,
          endTime,
          "NORMAL"
        );

        expect(result.available).toBe(true);
      });
    });

    describe("VEHICLE_UNAVAILABLE restriction", () => {
      const setupVehicleUnavailableRestriction = (startTime: Date) => {
        getLessonTypeRestrictions.mockResolvedValue([
          {
            date: startTime,
            block_reason: "VEHICLE_UNAVAILABLE",
            allowed_lesson_types: ["THEORY", "SIMULATOR"],
            blocked_lesson_types: ["NORMAL", "HIGHWAY", "OVERLAND", "NIGHT", "SPECIAL", "EXAM"],
            reason: null,
          },
        ]);
      };

      it("should return available for THEORY lesson", async () => {
        const { startTime, endTime } = createTestSlotTimes();
        setupVehicleUnavailableRestriction(startTime);

        const result = await availableSlotsService.isSlotAvailableForLessonType(
          instructorId,
          startTime,
          endTime,
          "THEORY"
        );

        expect(result.available).toBe(true);
      });

      it("should return unavailable for NORMAL lesson", async () => {
        const { startTime, endTime } = createTestSlotTimes();
        setupVehicleUnavailableRestriction(startTime);

        const result = await availableSlotsService.isSlotAvailableForLessonType(
          instructorId,
          startTime,
          endTime,
          "NORMAL"
        );

        expect(result.available).toBe(false);
        expect(result.reason).toMatch(/Fahrzeug/i);
      });
    });

    describe("THEORY_ONLY restriction", () => {
      const setupTheoryOnlyRestriction = (startTime: Date) => {
        getLessonTypeRestrictions.mockResolvedValue([
          {
            date: startTime,
            block_reason: "THEORY_ONLY",
            allowed_lesson_types: ["THEORY"],
            blocked_lesson_types: [
              "NORMAL",
              "HIGHWAY",
              "OVERLAND",
              "NIGHT",
              "SPECIAL",
              "EXAM",
              "SIMULATOR",
            ],
            reason: null,
          },
        ]);
      };

      it("should return unavailable for SIMULATOR lesson", async () => {
        const { startTime, endTime } = createTestSlotTimes();
        setupTheoryOnlyRestriction(startTime);

        const result = await availableSlotsService.isSlotAvailableForLessonType(
          instructorId,
          startTime,
          endTime,
          "SIMULATOR"
        );

        expect(result.available).toBe(false);
        expect(result.reason).toMatch(/Theorie/i);
      });
    });
  });
});
