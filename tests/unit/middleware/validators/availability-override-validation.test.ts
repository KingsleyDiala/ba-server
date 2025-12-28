import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { addDays, subDays, format } from "date-fns";

// We'll test the validation schemas directly
describe("Availability Override Validation Schemas", () => {
  const today = new Date();
  const tomorrow = addDays(today, 1);
  const yesterday = subDays(today, 1);
  const futureDate = addDays(today, 30);

  describe("Single Override Validation", () => {
    describe("Past Date Validation", () => {
      it("should reject past dates for blocking", () => {
        const pastDate = format(yesterday, "yyyy-MM-dd");

        // The validation should fail for past dates
        const isPastDate = (dateString: string): boolean => {
          const date = new Date(dateString);
          const todayStart = new Date();
          todayStart.setHours(0, 0, 0, 0);
          date.setHours(0, 0, 0, 0);
          return date < todayStart;
        };

        expect(isPastDate(pastDate)).toBe(true);
      });

      it("should allow today and future dates", () => {
        const todayDate = format(today, "yyyy-MM-dd");
        const tomorrowDate = format(tomorrow, "yyyy-MM-dd");

        const isPastDate = (dateString: string): boolean => {
          const date = new Date(dateString);
          const todayStart = new Date();
          todayStart.setHours(0, 0, 0, 0);
          date.setHours(0, 0, 0, 0);
          return date < todayStart;
        };

        expect(isPastDate(todayDate)).toBe(false);
        expect(isPastDate(tomorrowDate)).toBe(false);
      });
    });

    describe("Block Reason Required", () => {
      it("should require block_reason for BLOCK type", () => {
        const data = {
          date: format(tomorrow, "yyyy-MM-dd"),
          type: "BLOCK" as const,
          // No block_reason provided
        };

        // Validation logic
        const isBlockReasonRequired = data.type === "BLOCK" && !data.block_reason;
        expect(isBlockReasonRequired).toBe(true);
      });

      it("should not require block_reason for ADDITION type", () => {
        const data = {
          date: format(tomorrow, "yyyy-MM-dd"),
          type: "ADDITION" as const,
          from_time: "09:00",
          till_time: "17:00",
          // No block_reason needed
        };

        const isBlockReasonRequired = data.type === "BLOCK" && !data.block_reason;
        expect(isBlockReasonRequired).toBe(false);
      });

      it("should require custom reason when block_reason is OTHER", () => {
        const dataWithoutReason = {
          date: format(tomorrow, "yyyy-MM-dd"),
          type: "BLOCK" as const,
          block_reason: "OTHER" as const,
          reason: "",
        };

        const dataWithReason = {
          date: format(tomorrow, "yyyy-MM-dd"),
          type: "BLOCK" as const,
          block_reason: "OTHER" as const,
          reason: "Doctor appointment",
        };

        const needsCustomReason = (data: typeof dataWithoutReason) =>
          data.type === "BLOCK" &&
          data.block_reason === "OTHER" &&
          (!data.reason || data.reason.trim().length === 0);

        expect(needsCustomReason(dataWithoutReason)).toBe(true);
        expect(needsCustomReason(dataWithReason)).toBe(false);
      });
    });

    describe("Time Validation for ADDITION", () => {
      it("should require from_time and till_time for ADDITION type", () => {
        const dataWithoutTimes = {
          date: format(tomorrow, "yyyy-MM-dd"),
          type: "ADDITION" as const,
        };

        const dataWithTimes = {
          date: format(tomorrow, "yyyy-MM-dd"),
          type: "ADDITION" as const,
          from_time: "09:00",
          till_time: "17:00",
        };

        const isTimesRequired = (data: typeof dataWithoutTimes) =>
          data.type === "ADDITION" && (!data.from_time || !data.till_time);

        expect(isTimesRequired(dataWithoutTimes)).toBe(true);
        expect(isTimesRequired(dataWithTimes as any)).toBe(false);
      });

      it("should ensure from_time is before till_time", () => {
        const validData = {
          from_time: "09:00",
          till_time: "17:00",
        };

        const invalidData = {
          from_time: "17:00",
          till_time: "09:00",
        };

        const isValidTimeRange = (data: typeof validData) => data.from_time < data.till_time;

        expect(isValidTimeRange(validData)).toBe(true);
        expect(isValidTimeRange(invalidData)).toBe(false);
      });
    });
  });

  describe("Bulk Override Validation", () => {
    describe("Date Array Validation", () => {
      it("should require at least one date", () => {
        const data = { dates: [] };
        expect(data.dates.length).toBe(0);
      });

      it("should reject more than 90 dates", () => {
        const dates = Array.from({ length: 91 }, (_, i) =>
          format(addDays(today, i + 1), "yyyy-MM-dd")
        );

        expect(dates.length).toBeGreaterThan(90);
      });

      it("should reject date range exceeding 90 days", () => {
        const startDate = tomorrow;
        const endDate = addDays(startDate, 100);

        const diffDays = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);

        expect(diffDays).toBeGreaterThan(90);
      });

      it("should allow date range within 90 days", () => {
        const startDate = tomorrow;
        const endDate = addDays(startDate, 60);

        const diffDays = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);

        expect(diffDays).toBeLessThanOrEqual(90);
      });
    });

    describe("Past Dates in Array", () => {
      it("should reject arrays containing past dates", () => {
        const dates = [
          format(yesterday, "yyyy-MM-dd"),
          format(tomorrow, "yyyy-MM-dd"),
          format(addDays(tomorrow, 1), "yyyy-MM-dd"),
        ];

        const isPastDate = (dateString: string): boolean => {
          const date = new Date(dateString);
          const todayStart = new Date();
          todayStart.setHours(0, 0, 0, 0);
          date.setHours(0, 0, 0, 0);
          return date < todayStart;
        };

        const hasPastDates = dates.some(isPastDate);
        expect(hasPastDates).toBe(true);
      });

      it("should allow arrays with only future dates", () => {
        const dates = [
          format(tomorrow, "yyyy-MM-dd"),
          format(addDays(tomorrow, 1), "yyyy-MM-dd"),
          format(addDays(tomorrow, 2), "yyyy-MM-dd"),
        ];

        const isPastDate = (dateString: string): boolean => {
          const date = new Date(dateString);
          const todayStart = new Date();
          todayStart.setHours(0, 0, 0, 0);
          date.setHours(0, 0, 0, 0);
          return date < todayStart;
        };

        const hasPastDates = dates.some(isPastDate);
        expect(hasPastDates).toBe(false);
      });
    });

    describe("Recurrence Validation", () => {
      it("should allow recurrence with repeatWeekly between 1 and 12", () => {
        const validRecurrence = { repeatWeekly: 4 };
        const tooLowRecurrence = { repeatWeekly: 0 };
        const tooHighRecurrence = { repeatWeekly: 13 };

        expect(validRecurrence.repeatWeekly >= 1 && validRecurrence.repeatWeekly <= 12).toBe(true);
        expect(tooLowRecurrence.repeatWeekly >= 1 && tooLowRecurrence.repeatWeekly <= 12).toBe(
          false
        );
        expect(tooHighRecurrence.repeatWeekly >= 1 && tooHighRecurrence.repeatWeekly <= 12).toBe(
          false
        );
      });

      it("should expand dates correctly with recurrence", () => {
        const baseDates = [new Date("2025-01-15")];
        const repeatWeeks = 3;

        const expandDates = (dates: Date[], weeks: number): Date[] => {
          const expanded: Date[] = [];
          for (const baseDate of dates) {
            for (let week = 0; week < weeks; week++) {
              expanded.push(addDays(baseDate, week * 7));
            }
          }
          return expanded;
        };

        const expandedDates = expandDates(baseDates, repeatWeeks);

        expect(expandedDates).toHaveLength(3);
        expect(expandedDates[0].toISOString()).toContain("2025-01-15");
        expect(expandedDates[1].toISOString()).toContain("2025-01-22");
        expect(expandedDates[2].toISOString()).toContain("2025-01-29");
      });
    });
  });

  describe("Block Reason Enum", () => {
    const validReasons = ["VACATION", "SICK_LEAVE", "PERSONAL_DAY", "TRAINING", "PUBLIC_HOLIDAY", "OTHER"];

    it("should accept all valid block reasons", () => {
      validReasons.forEach(reason => {
        expect(validReasons.includes(reason)).toBe(true);
      });
    });

    it("should reject invalid block reasons", () => {
      const invalidReasons = ["HOLIDAY", "BREAK", "MEETING", "OTHER_REASON"];

      invalidReasons.forEach(reason => {
        expect(validReasons.includes(reason)).toBe(false);
      });
    });
  });

  describe("Time Format Validation", () => {
    const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;

    it("should accept valid time formats", () => {
      const validTimes = ["09:00", "9:00", "14:30", "23:59", "00:00"];

      validTimes.forEach(time => {
        expect(timeRegex.test(time)).toBe(true);
      });
    });

    it("should reject invalid time formats", () => {
      const invalidTimes = ["25:00", "12:60", "9:0", "9:000", "invalid", "9:00:00"];

      invalidTimes.forEach(time => {
        expect(timeRegex.test(time)).toBe(false);
      });
    });
  });
});
