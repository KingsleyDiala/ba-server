import { describe, it, expect } from "@jest/globals";
import {
  buildOpeningHours,
  type OpeningHoursSettings,
  type OpeningHours,
} from "../../../src/utils/opening-hours";

describe("Opening Hours Utility", () => {
  describe("buildOpeningHours", () => {
    it("should return has_hours false and empty compact for empty settings", () => {
      const settings: OpeningHoursSettings = {};
      const result = buildOpeningHours(settings);

      expect(result.has_hours).toBe(false);
      expect(result.compact).toBe("");
      expect(result.monday).toBeNull();
      expect(result.tuesday).toBeNull();
      expect(result.wednesday).toBeNull();
      expect(result.thursday).toBeNull();
      expect(result.friday).toBeNull();
      expect(result.saturday).toBeNull();
      expect(result.sunday).toBeNull();
    });

    it("should return null for closed days", () => {
      const settings: OpeningHoursSettings = {
        monday_is_open: false,
        monday_open_time: "09:00",
        monday_close_time: "17:00",
        tuesday_is_open: false,
      };
      const result = buildOpeningHours(settings);

      expect(result.monday).toBeNull();
      expect(result.tuesday).toBeNull();
      expect(result.has_hours).toBe(false);
    });

    it("should return null when open time is missing", () => {
      const settings: OpeningHoursSettings = {
        monday_is_open: true,
        monday_open_time: null,
        monday_close_time: "17:00",
      };
      const result = buildOpeningHours(settings);

      expect(result.monday).toBeNull();
    });

    it("should return null when close time is missing", () => {
      const settings: OpeningHoursSettings = {
        monday_is_open: true,
        monday_open_time: "09:00",
        monday_close_time: null,
      };
      const result = buildOpeningHours(settings);

      expect(result.monday).toBeNull();
    });

    it("should format a single day correctly", () => {
      const settings: OpeningHoursSettings = {
        monday_is_open: true,
        monday_open_time: "09:00",
        monday_close_time: "17:00",
      };
      const result = buildOpeningHours(settings);

      expect(result.has_hours).toBe(true);
      expect(result.monday).toBe("09:00 - 17:00");
      expect(result.compact).toBe("Mo: 09:00 - 17:00");
    });

    it("should group consecutive days with the same hours", () => {
      const settings: OpeningHoursSettings = {
        monday_is_open: true,
        monday_open_time: "09:00",
        monday_close_time: "17:00",
        tuesday_is_open: true,
        tuesday_open_time: "09:00",
        tuesday_close_time: "17:00",
        wednesday_is_open: true,
        wednesday_open_time: "09:00",
        wednesday_close_time: "17:00",
      };
      const result = buildOpeningHours(settings);

      expect(result.has_hours).toBe(true);
      expect(result.compact).toBe("Mo-Mi: 09:00 - 17:00");
    });

    it("should separate days with different hours", () => {
      const settings: OpeningHoursSettings = {
        monday_is_open: true,
        monday_open_time: "09:00",
        monday_close_time: "17:00",
        tuesday_is_open: true,
        tuesday_open_time: "08:00",
        tuesday_close_time: "18:00",
      };
      const result = buildOpeningHours(settings);

      expect(result.has_hours).toBe(true);
      expect(result.compact).toBe("Mo: 09:00 - 17:00 | Di: 08:00 - 18:00");
    });

    it("should handle typical German weekday hours", () => {
      const settings: OpeningHoursSettings = {
        monday_is_open: true,
        monday_open_time: "09:00",
        monday_close_time: "17:00",
        tuesday_is_open: true,
        tuesday_open_time: "09:00",
        tuesday_close_time: "17:00",
        wednesday_is_open: true,
        wednesday_open_time: "09:00",
        wednesday_close_time: "17:00",
        thursday_is_open: true,
        thursday_open_time: "09:00",
        thursday_close_time: "17:00",
        friday_is_open: true,
        friday_open_time: "09:00",
        friday_close_time: "17:00",
        saturday_is_open: true,
        saturday_open_time: "09:00",
        saturday_close_time: "13:00",
        sunday_is_open: false,
      };
      const result = buildOpeningHours(settings);

      expect(result.has_hours).toBe(true);
      expect(result.compact).toBe("Mo-Fr: 09:00 - 17:00 | Sa: 09:00 - 13:00");
      expect(result.sunday).toBeNull();
    });

    it("should handle non-consecutive days with same hours", () => {
      const settings: OpeningHoursSettings = {
        monday_is_open: true,
        monday_open_time: "09:00",
        monday_close_time: "17:00",
        tuesday_is_open: false,
        wednesday_is_open: true,
        wednesday_open_time: "09:00",
        wednesday_close_time: "17:00",
      };
      const result = buildOpeningHours(settings);

      // Days with same hours are grouped even if non-consecutive in calendar
      // (closed days are filtered out before grouping)
      expect(result.compact).toBe("Mo-Mi: 09:00 - 17:00");
    });

    it("should handle all days open with same hours", () => {
      const settings: OpeningHoursSettings = {
        monday_is_open: true,
        monday_open_time: "08:00",
        monday_close_time: "20:00",
        tuesday_is_open: true,
        tuesday_open_time: "08:00",
        tuesday_close_time: "20:00",
        wednesday_is_open: true,
        wednesday_open_time: "08:00",
        wednesday_close_time: "20:00",
        thursday_is_open: true,
        thursday_open_time: "08:00",
        thursday_close_time: "20:00",
        friday_is_open: true,
        friday_open_time: "08:00",
        friday_close_time: "20:00",
        saturday_is_open: true,
        saturday_open_time: "08:00",
        saturday_close_time: "20:00",
        sunday_is_open: true,
        sunday_open_time: "08:00",
        sunday_close_time: "20:00",
      };
      const result = buildOpeningHours(settings);

      expect(result.has_hours).toBe(true);
      expect(result.compact).toBe("Mo-So: 08:00 - 20:00");
    });

    it("should handle edge case with only Sunday open", () => {
      const settings: OpeningHoursSettings = {
        monday_is_open: false,
        tuesday_is_open: false,
        wednesday_is_open: false,
        thursday_is_open: false,
        friday_is_open: false,
        saturday_is_open: false,
        sunday_is_open: true,
        sunday_open_time: "10:00",
        sunday_close_time: "14:00",
      };
      const result = buildOpeningHours(settings);

      expect(result.has_hours).toBe(true);
      expect(result.sunday).toBe("10:00 - 14:00");
      expect(result.compact).toBe("So: 10:00 - 14:00");
    });

    it("should handle undefined values", () => {
      const settings: OpeningHoursSettings = {
        monday_is_open: undefined,
        monday_open_time: undefined,
        monday_close_time: undefined,
      };
      const result = buildOpeningHours(settings);

      expect(result.monday).toBeNull();
    });

    it("should handle mixed null and undefined values", () => {
      const settings: OpeningHoursSettings = {
        monday_is_open: true,
        monday_open_time: undefined,
        monday_close_time: null,
        tuesday_is_open: null,
        tuesday_open_time: "09:00",
        tuesday_close_time: "17:00",
      };
      const result = buildOpeningHours(settings);

      expect(result.monday).toBeNull();
      expect(result.tuesday).toBeNull(); // is_open is null/false
    });

    it("should return individual day properties correctly", () => {
      const settings: OpeningHoursSettings = {
        monday_is_open: true,
        monday_open_time: "09:00",
        monday_close_time: "17:00",
        saturday_is_open: true,
        saturday_open_time: "10:00",
        saturday_close_time: "14:00",
      };
      const result = buildOpeningHours(settings);

      expect(result.monday).toBe("09:00 - 17:00");
      expect(result.tuesday).toBeNull();
      expect(result.wednesday).toBeNull();
      expect(result.thursday).toBeNull();
      expect(result.friday).toBeNull();
      expect(result.saturday).toBe("10:00 - 14:00");
      expect(result.sunday).toBeNull();
    });
  });
});
