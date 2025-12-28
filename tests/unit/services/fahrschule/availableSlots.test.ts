import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { format, addDays } from "date-fns";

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

describe("AvailableSlots Service", () => {
  let availableSlotsService: typeof import("../../../../src/services/db/fahrschule/availableSlots.js");
  let prisma: any;
  let getBlockOverrides: jest.Mock<any>;
  let getBlockOverridesWithReasons: jest.Mock<any>;
  let getAdditionOverrides: jest.Mock<any>;
  let getOrCreateSettings: jest.Mock<any>;

  const mockSettings = {
    id: "settings-1",
    instructor_id: "instructor-1",
    auto_approve: false,
    request_expiry_hours: 24,
    booking_window_days: 14,
    min_notice_hours: 0,
  };

  const mockAvailability = [
    {
      day: "MONDAY",
      is_available: true,
      from_time: "09:00",
      till_time: "12:00",
      deleted_at: null,
    },
  ];

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const overrideModule = await import(
      "../../../../src/services/db/fahrschule/availabilityOverride.js"
    );
    getBlockOverrides = overrideModule.getBlockOverrides as jest.Mock<any>;
    getBlockOverridesWithReasons =
      overrideModule.getBlockOverridesWithReasons as jest.Mock<any>;
    getAdditionOverrides = overrideModule.getAdditionOverrides as jest.Mock<any>;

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
    getOrCreateSettings.mockResolvedValue(mockSettings);
    getBlockOverrides.mockResolvedValue([]);
    // getBlockOverridesWithReasons returns an array of { date, block_reason, reason }
    getBlockOverridesWithReasons.mockResolvedValue([]);
    getAdditionOverrides.mockResolvedValue([]);
    prisma.trainingAppointment.findMany.mockResolvedValue([]);
    prisma.bookingRequest.findMany.mockResolvedValue([]);
  });

  // ============= getAvailableSlotsForDate Tests =============

  describe("getAvailableSlotsForDate", () => {
    it("should return empty array for blocked day", async () => {
      const testDate = addDays(new Date(), 1);
      // getBlockOverridesWithReasons returns array of { date, block_reason, reason }
      getBlockOverridesWithReasons.mockResolvedValue([
        { date: testDate, block_reason: "VACATION", reason: null },
      ]);

      const result = await availableSlotsService.getAvailableSlotsForDate(
        "instructor-1",
        testDate
      );

      expect(result).toEqual([]);
    });

    it("should return empty array when instructor has no availability", async () => {
      const testDate = addDays(new Date(), 1);
      prisma.drivingInstructor.findUnique.mockResolvedValue({
        id: "instructor-1",
        availability: [],
      });

      const result = await availableSlotsService.getAvailableSlotsForDate(
        "instructor-1",
        testDate
      );

      expect(result).toEqual([]);
    });

    it("should generate 15-minute slots based on availability", async () => {
      // Create a future Monday
      const today = new Date();
      let testDate = today;
      while (testDate.getDay() !== 1) {
        testDate = addDays(testDate, 1);
      }
      // Make sure it's at least 1 day in the future
      if (testDate <= today) {
        testDate = addDays(testDate, 7);
      }

      prisma.drivingInstructor.findUnique.mockResolvedValue({
        id: "instructor-1",
        availability: mockAvailability,
      });

      const result = await availableSlotsService.getAvailableSlotsForDate(
        "instructor-1",
        testDate
      );

      // 09:00 to 12:00 = 3 hours = 12 slots of 15 minutes each
      expect(result.length).toBe(12);
      expect(result[0].time).toBe("09:00");
      expect(result[11].time).toBe("11:45");
    });

    it("should mark slots as booked when appointment exists", async () => {
      const today = new Date();
      let testDate = today;
      while (testDate.getDay() !== 1) {
        testDate = addDays(testDate, 1);
      }
      if (testDate <= today) {
        testDate = addDays(testDate, 7);
      }

      const dateStr = format(testDate, "yyyy-MM-dd");
      const appointmentStart = new Date(`${dateStr}T10:00:00`);
      const appointmentEnd = new Date(`${dateStr}T10:45:00`);

      prisma.drivingInstructor.findUnique.mockResolvedValue({
        id: "instructor-1",
        availability: mockAvailability,
      });
      prisma.trainingAppointment.findMany.mockResolvedValue([
        { start: appointmentStart, end: appointmentEnd },
      ]);

      const result = await availableSlotsService.getAvailableSlotsForDate(
        "instructor-1",
        testDate
      );

      const bookedSlots = result.filter((s) => s.reason === "booked");
      expect(bookedSlots.length).toBeGreaterThan(0);
    });

    it("should mark slots as pending when booking request exists", async () => {
      const today = new Date();
      let testDate = today;
      while (testDate.getDay() !== 1) {
        testDate = addDays(testDate, 1);
      }
      if (testDate <= today) {
        testDate = addDays(testDate, 7);
      }

      const dateStr = format(testDate, "yyyy-MM-dd");
      const requestStart = new Date(`${dateStr}T11:00:00`);
      const requestEnd = new Date(`${dateStr}T11:45:00`);

      prisma.drivingInstructor.findUnique.mockResolvedValue({
        id: "instructor-1",
        availability: mockAvailability,
      });
      prisma.bookingRequest.findMany.mockResolvedValue([
        { requested_start: requestStart, requested_end: requestEnd },
      ]);

      const result = await availableSlotsService.getAvailableSlotsForDate(
        "instructor-1",
        testDate
      );

      const pendingSlots = result.filter((s) => s.reason === "pending_request");
      expect(pendingSlots.length).toBeGreaterThan(0);
    });

    it("should include addition override slots", async () => {
      const today = new Date();
      let testDate = today;
      // Get a day that's NOT Monday (so normal availability is empty)
      while (testDate.getDay() !== 2) {
        // Tuesday
        testDate = addDays(testDate, 1);
      }
      if (testDate <= today) {
        testDate = addDays(testDate, 7);
      }

      prisma.drivingInstructor.findUnique.mockResolvedValue({
        id: "instructor-1",
        availability: [], // No weekly availability on Tuesday
      });

      // Add an override for extra hours on this Tuesday
      getAdditionOverrides.mockResolvedValue([
        {
          date: testDate,
          type: "ADDITION",
          from_time: "14:00",
          till_time: "16:00",
        },
      ]);

      const result = await availableSlotsService.getAvailableSlotsForDate(
        "instructor-1",
        testDate
      );

      // 14:00 to 16:00 = 2 hours = 8 slots
      expect(result.length).toBe(8);
      expect(result[0].time).toBe("14:00");
    });
  });

  // ============= getAvailableSlotsForRange Tests =============

  describe("getAvailableSlotsForRange", () => {
    it("should return slots for multiple days", async () => {
      const startDate = addDays(new Date(), 1);
      const endDate = addDays(new Date(), 3);

      prisma.drivingInstructor.findUnique.mockResolvedValue({
        id: "instructor-1",
        availability: mockAvailability,
      });

      const result = await availableSlotsService.getAvailableSlotsForRange(
        "instructor-1",
        startDate,
        endDate
      );

      // Should have 3 days of results - access .days property
      expect(result.days.length).toBe(3);
      expect(result.days[0].date).toBeDefined();
      expect(result.days[0].slots).toBeDefined();
    });

    it("should mark blocked days correctly", async () => {
      const startDate = addDays(new Date(), 1);
      const endDate = addDays(new Date(), 3);
      const blockedDate = addDays(new Date(), 2);

      // getBlockOverridesWithReasons returns array of { date, block_reason, reason }
      getBlockOverridesWithReasons.mockResolvedValue([
        { date: blockedDate, block_reason: "VACATION", reason: null },
      ]);

      prisma.drivingInstructor.findUnique.mockResolvedValue({
        id: "instructor-1",
        availability: [],
      });

      const result = await availableSlotsService.getAvailableSlotsForRange(
        "instructor-1",
        startDate,
        endDate
      );

      // Access .days property for the array
      const blockedDay = result.days.find((d) => d.is_blocked);
      expect(blockedDay).toBeDefined();
      expect(blockedDay?.slots).toEqual([]);
    });

    it("should respect booking window from settings", async () => {
      const startDate = addDays(new Date(), 1);
      const endDate = addDays(new Date(), 30); // Beyond 14-day window

      getOrCreateSettings.mockResolvedValue({
        ...mockSettings,
        booking_window_days: 7, // Only 7 days allowed
      });

      prisma.drivingInstructor.findUnique.mockResolvedValue({
        id: "instructor-1",
        availability: [],
      });

      const result = await availableSlotsService.getAvailableSlotsForRange(
        "instructor-1",
        startDate,
        endDate
      );

      // Should be limited to 7 days from now - access .days property
      expect(result.days.length).toBeLessThanOrEqual(7);
    });
  });

  // ============= isSlotAvailable Tests =============

  describe("isSlotAvailable", () => {
    it("should return available true for open slot", async () => {
      const startTime = addDays(new Date(), 2);
      startTime.setHours(10, 0, 0, 0);
      const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      const result = await availableSlotsService.isSlotAvailable(
        "instructor-1",
        startTime,
        endTime
      );

      expect(result.available).toBe(true);
    });

    it("should return unavailable for blocked day", async () => {
      const startTime = addDays(new Date(), 2);
      const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

      // getBlockOverrides still returns array of dates for isSlotAvailable
      getBlockOverrides.mockResolvedValue([startTime]);

      const result = await availableSlotsService.isSlotAvailable(
        "instructor-1",
        startTime,
        endTime
      );

      expect(result.available).toBe(false);
      expect(result.reason).toMatch(/blocked/i);
    });

    it("should return unavailable when appointment exists", async () => {
      const startTime = addDays(new Date(), 2);
      startTime.setHours(10, 0, 0, 0);
      const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

      prisma.trainingAppointment.findFirst.mockResolvedValue({ id: "apt-1" });

      const result = await availableSlotsService.isSlotAvailable(
        "instructor-1",
        startTime,
        endTime
      );

      expect(result.available).toBe(false);
      expect(result.reason).toMatch(/booked/i);
    });

    it("should return unavailable when pending request exists", async () => {
      const startTime = addDays(new Date(), 2);
      startTime.setHours(10, 0, 0, 0);
      const endTime = new Date(startTime.getTime() + 45 * 60 * 1000);

      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.bookingRequest.findFirst.mockResolvedValue({ id: "req-1" });

      const result = await availableSlotsService.isSlotAvailable(
        "instructor-1",
        startTime,
        endTime
      );

      expect(result.available).toBe(false);
      expect(result.reason).toMatch(/pending/i);
    });
  });
});
