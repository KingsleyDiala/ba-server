import { jest } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  drivingInstructor: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  trainingAppointment: {
    findMany: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
  },
  bookingRequest: {
    findMany: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock availability override functions
const mockGetBlockOverrides = jest.fn() as jest.Mock<any>;
const mockGetBlockOverridesWithReasons = jest.fn() as jest.Mock<any>;
const mockGetAdditionOverrides = jest.fn() as jest.Mock<any>;
const mockGetTimeSlotBlocks = jest.fn() as jest.Mock<any>;
const mockGetScheduleAdjustments = jest.fn() as jest.Mock<any>;
const mockGetLessonTypeRestrictions = jest.fn() as jest.Mock<any>;
const mockIsLessonTypeRestrictionReason = jest.fn() as jest.Mock<any>;

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/availabilityOverride.js",
  () => ({
    __esModule: true,
    getBlockOverrides: mockGetBlockOverrides,
    getBlockOverridesWithReasons: mockGetBlockOverridesWithReasons,
    getAdditionOverrides: mockGetAdditionOverrides,
    getTimeSlotBlocks: mockGetTimeSlotBlocks,
    getScheduleAdjustments: mockGetScheduleAdjustments,
    getLessonTypeRestrictions: mockGetLessonTypeRestrictions,
    isLessonTypeRestrictionReason: mockIsLessonTypeRestrictionReason,
  })
);

// Mock instructor booking settings
const mockGetOrCreateSettings = jest.fn() as jest.Mock<any>;
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/instructorBookingSettings.js",
  () => ({
    __esModule: true,
    getOrCreateSettings: mockGetOrCreateSettings,
  })
);

// Mock the companySettings module
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/companySettings.js",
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

// Import service after mocking
const {
  getAvailableSlotsForDate,
  getAvailableSlotsForRange,
  isSlotAvailable,
  isSlotAvailableForLessonType,
} = await import("../../../../../src/services/db/fahrschule/availableSlots.js");

describe("Available Slots Service Tests", () => {
  const instructorId = "instructor-1";
  const testDate = new Date("2024-06-15"); // Saturday
  const mondayDate = new Date("2024-06-17"); // Monday

  beforeEach(() => {
    jest.clearAllMocks();

    // Default mock implementations
    mockGetBlockOverrides.mockResolvedValue([]);
    mockGetBlockOverridesWithReasons.mockResolvedValue([]);
    mockGetAdditionOverrides.mockResolvedValue([]);
    mockGetTimeSlotBlocks.mockResolvedValue([]);
    mockGetScheduleAdjustments.mockResolvedValue([]);
    mockGetLessonTypeRestrictions.mockResolvedValue([]);
    mockIsLessonTypeRestrictionReason.mockReturnValue(false);

    mockGetOrCreateSettings.mockResolvedValue({
      booking_window_days: 14,
      min_notice_hours: 24,
      auto_approve: false,
      request_expiry_hours: 48,
    });

    mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);
    mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
    mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
      id: instructorId,
      availability: [
        {
          day: "MONDAY",
          is_available: true,
          from_time: "08:00",
          till_time: "17:00",
          deleted_at: null,
        },
        {
          day: "FRIDAY",
          is_available: true,
          from_time: "08:00",
          till_time: "12:00",
          deleted_at: null,
        },
      ],
    });
  });

  describe("getAvailableSlotsForDate", () => {
    it("should return empty array when day is blocked", async () => {
      mockGetBlockOverrides.mockResolvedValue([testDate]);

      const result = await getAvailableSlotsForDate(instructorId, testDate);

      expect(result).toEqual([]);
    });

    it("should return empty array when no availability for day", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        id: instructorId,
        availability: [], // No availability
      });

      const result = await getAvailableSlotsForDate(instructorId, mondayDate);

      expect(result).toEqual([]);
    });

    it("should generate 15-minute slots from weekly availability", async () => {
      // Set instructor availability for Monday
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        id: instructorId,
        availability: [
          {
            day: "MONDAY",
            is_available: true,
            from_time: "09:00",
            till_time: "10:00", // 1 hour = 4 slots
            deleted_at: null,
          },
        ],
      });

      // Set date to a future Monday to avoid past slot filtering
      const futureMondayDate = new Date("2025-06-16T00:00:00");
      const result = await getAvailableSlotsForDate(instructorId, futureMondayDate);

      // Should have 4 15-minute slots: 09:00, 09:15, 09:30, 09:45
      expect(result.length).toBe(4);
      expect(result[0].time).toBe("09:00");
      expect(result[1].time).toBe("09:15");
      expect(result[2].time).toBe("09:30");
      expect(result[3].time).toBe("09:45");
    });

    it("should include addition overrides in availability", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        id: instructorId,
        availability: [],
      });

      // Add extra availability via override
      mockGetAdditionOverrides.mockResolvedValue([
        {
          from_time: "18:00",
          till_time: "19:00",
        },
      ]);

      // Set date to future to avoid past slot filtering
      const futureSaturdayDate = new Date("2025-06-14T00:00:00");
      const result = await getAvailableSlotsForDate(instructorId, futureSaturdayDate);

      // Should have 4 15-minute slots from addition: 18:00, 18:15, 18:30, 18:45
      expect(result.length).toBe(4);
      expect(result[0].time).toBe("18:00");
    });

    it("should mark booked slots as unavailable", async () => {
      // Use a far future Monday to ensure slots aren't filtered as "past"
      const futureYear = 2030;
      const futureMondayDate = new Date(`${futureYear}-06-17T00:00:00`); // Monday

      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        id: instructorId,
        availability: [
          {
            day: "MONDAY",
            is_available: true,
            from_time: "09:00",
            till_time: "10:00",
            deleted_at: null,
          },
        ],
      });

      // Add existing appointment at 09:00-09:30
      const appointmentStart = new Date(`${futureYear}-06-17T09:00:00`);
      const appointmentEnd = new Date(`${futureYear}-06-17T09:30:00`);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([
        {
          start: appointmentStart,
          end: appointmentEnd,
        },
      ]);

      const result = await getAvailableSlotsForDate(instructorId, futureMondayDate);

      // First two slots (09:00, 09:15) should be booked
      const bookedSlots = result.filter(s => s.reason === "booked");
      const availableSlots = result.filter(s => s.available);

      expect(bookedSlots.length).toBe(2);
      expect(availableSlots.length).toBe(2);
    });

    it("should mark slots with pending requests as unavailable", async () => {
      // Use a far future Monday to ensure slots aren't filtered as "past"
      const futureYear = 2030;
      const futureMondayDate = new Date(`${futureYear}-06-17T00:00:00`); // Monday

      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        id: instructorId,
        availability: [
          {
            day: "MONDAY",
            is_available: true,
            from_time: "09:00",
            till_time: "10:00",
            deleted_at: null,
          },
        ],
      });

      // Add pending booking request at 09:00-09:45
      mockPrisma.bookingRequest.findMany.mockResolvedValue([
        {
          requested_start: new Date(`${futureYear}-06-17T09:00:00`),
          requested_end: new Date(`${futureYear}-06-17T09:45:00`),
        },
      ]);

      const result = await getAvailableSlotsForDate(instructorId, futureMondayDate);

      const pendingSlots = result.filter(s => s.reason === "pending_request");
      expect(pendingSlots.length).toBe(3); // 09:00, 09:15, 09:30
    });

    it("should mark slots blocked by time slot blocks as unavailable", async () => {
      // Use a far future Monday to ensure slots aren't filtered as "past"
      const futureYear = 2030;
      const futureMondayDate = new Date(`${futureYear}-06-17T00:00:00`); // Monday

      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        id: instructorId,
        availability: [
          {
            day: "MONDAY",
            is_available: true,
            from_time: "09:00",
            till_time: "10:00",
            deleted_at: null,
          },
        ],
      });

      // Add lunch break block at 09:30-10:00
      mockGetTimeSlotBlocks.mockResolvedValue([
        {
          from_time: "09:30",
          till_time: "10:00",
        },
      ]);

      const result = await getAvailableSlotsForDate(instructorId, futureMondayDate);

      const blockedSlots = result.filter(s => s.reason === "blocked");
      expect(blockedSlots.length).toBe(2); // 09:30, 09:45
    });
  });

  describe("getAvailableSlotsForRange", () => {
    it("should return slots for multiple days", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        id: instructorId,
        availability: [
          {
            day: "MONDAY",
            is_available: true,
            from_time: "09:00",
            till_time: "10:00",
            deleted_at: null,
          },
          {
            day: "TUESDAY",
            is_available: true,
            from_time: "09:00",
            till_time: "10:00",
            deleted_at: null,
          },
        ],
      });

      const startDate = new Date("2025-06-16"); // Monday
      const endDate = new Date("2025-06-17"); // Tuesday

      const result = await getAvailableSlotsForRange(instructorId, startDate, endDate);

      expect(result.days).toHaveLength(2);
      expect(result.settings).toBeDefined();
      expect(result.settings.booking_window_days).toBe(14);
    });

    it("should mark blocked days correctly", async () => {
      mockGetBlockOverridesWithReasons.mockResolvedValue([
        {
          date: new Date("2025-06-16"),
          block_reason: "VACATION",
          reason: null,
        },
      ]);

      const startDate = new Date("2025-06-16"); // Monday
      const endDate = new Date("2025-06-16");

      const result = await getAvailableSlotsForRange(instructorId, startDate, endDate);

      expect(result.days[0].is_blocked).toBe(true);
      expect(result.days[0].block_reason).toBe("VACATION");
      expect(result.days[0].slots).toHaveLength(0);
    });

    it("should include lesson type restrictions on non-blocked days", async () => {
      mockGetLessonTypeRestrictions.mockResolvedValue([
        {
          date: new Date("2025-06-16"),
          block_reason: "VEHICLE_UNAVAILABLE",
          allowed_lesson_types: ["THEORY"],
          blocked_lesson_types: ["NORMAL", "HIGHWAY"],
        },
      ]);

      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        id: instructorId,
        availability: [
          {
            day: "MONDAY",
            is_available: true,
            from_time: "09:00",
            till_time: "10:00",
            deleted_at: null,
          },
        ],
      });

      const startDate = new Date("2025-06-16"); // Monday
      const endDate = new Date("2025-06-16");

      const result = await getAvailableSlotsForRange(instructorId, startDate, endDate);

      expect(result.days[0].lesson_type_restriction).toBeDefined();
      expect(result.days[0].lesson_type_restriction?.type).toBe("VEHICLE_UNAVAILABLE");
    });

    it("should include instructor booking settings in response", async () => {
      const startDate = new Date("2025-06-16");
      const endDate = new Date("2025-06-16");

      const result = await getAvailableSlotsForRange(instructorId, startDate, endDate);

      expect(result.settings).toEqual({
        slot_duration_mins: 45,
        booking_window_days: 14,
        min_notice_hours: 24,
        auto_approve: false,
        request_expiry_hours: 48,
      });
    });
  });

  describe("isSlotAvailable", () => {
    it("should return unavailable when day is blocked", async () => {
      mockGetBlockOverrides.mockResolvedValue([new Date("2025-06-16")]);

      const start = new Date("2025-06-16T09:00:00");
      const end = new Date("2025-06-16T09:45:00");

      const result = await isSlotAvailable(instructorId, start, end);

      expect(result.available).toBe(false);
      expect(result.reason).toBe("Day is blocked");
    });

    it("should return unavailable when slot has existing appointment", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue({
        id: "apt-1",
        start: new Date("2025-06-16T09:00:00"),
        end: new Date("2025-06-16T09:45:00"),
      });

      const start = new Date("2025-06-16T09:00:00");
      const end = new Date("2025-06-16T09:45:00");

      const result = await isSlotAvailable(instructorId, start, end);

      expect(result.available).toBe(false);
      expect(result.reason).toBe("Time slot is already booked");
    });

    it("should return unavailable when slot has pending request", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        id: "req-1",
        requested_start: new Date("2025-06-16T09:00:00"),
        requested_end: new Date("2025-06-16T09:45:00"),
      });

      const start = new Date("2025-06-16T09:00:00");
      const end = new Date("2025-06-16T09:45:00");

      const result = await isSlotAvailable(instructorId, start, end);

      expect(result.available).toBe(false);
      expect(result.reason).toBe("A booking request is pending for this time");
    });

    it("should return unavailable when slot has time slot block", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockGetTimeSlotBlocks.mockResolvedValue([
        {
          from_time: "09:00",
          till_time: "10:00",
        },
      ]);

      const start = new Date("2025-06-16T09:00:00");
      const end = new Date("2025-06-16T09:45:00");

      const result = await isSlotAvailable(instructorId, start, end);

      expect(result.available).toBe(false);
      expect(result.reason).toBe("Time slot is blocked");
    });

    it("should return available when no conflicts", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      const start = new Date("2025-06-16T09:00:00");
      const end = new Date("2025-06-16T09:45:00");

      const result = await isSlotAvailable(instructorId, start, end);

      expect(result.available).toBe(true);
    });
  });

  describe("isSlotAvailableForLessonType", () => {
    it("should check basic availability first", async () => {
      mockGetBlockOverrides.mockResolvedValue([new Date("2025-06-16")]);

      const start = new Date("2025-06-16T09:00:00");
      const end = new Date("2025-06-16T09:45:00");

      const result = await isSlotAvailableForLessonType(
        instructorId,
        start,
        end,
        "NORMAL"
      );

      expect(result.available).toBe(false);
      expect(result.reason).toBe("Day is blocked");
    });

    it("should return unavailable when lesson type is blocked", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockGetLessonTypeRestrictions.mockResolvedValue([
        {
          date: new Date("2025-06-16"),
          block_reason: "VEHICLE_UNAVAILABLE",
          allowed_lesson_types: ["THEORY"],
          blocked_lesson_types: ["NORMAL", "HIGHWAY"],
          reason: null,
        },
      ]);

      const start = new Date("2025-06-16T09:00:00");
      const end = new Date("2025-06-16T09:45:00");

      const result = await isSlotAvailableForLessonType(
        instructorId,
        start,
        end,
        "NORMAL"
      );

      expect(result.available).toBe(false);
      expect(result.reason).toContain("NORMAL nicht möglich");
    });

    it("should return available when lesson type is allowed", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockGetLessonTypeRestrictions.mockResolvedValue([
        {
          date: new Date("2025-06-16"),
          block_reason: "VEHICLE_UNAVAILABLE",
          allowed_lesson_types: ["THEORY"],
          blocked_lesson_types: ["NORMAL", "HIGHWAY"],
          reason: null,
        },
      ]);

      const start = new Date("2025-06-16T09:00:00");
      const end = new Date("2025-06-16T09:45:00");

      const result = await isSlotAvailableForLessonType(
        instructorId,
        start,
        end,
        "THEORY"
      );

      expect(result.available).toBe(true);
    });

    it("should return available when no restrictions exist", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockGetLessonTypeRestrictions.mockResolvedValue([]);

      const start = new Date("2025-06-16T09:00:00");
      const end = new Date("2025-06-16T09:45:00");

      const result = await isSlotAvailableForLessonType(
        instructorId,
        start,
        end,
        "NORMAL"
      );

      expect(result.available).toBe(true);
    });
  });
});
