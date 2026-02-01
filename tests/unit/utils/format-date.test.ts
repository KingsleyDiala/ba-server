import { describe, it, expect } from "@jest/globals";
import { enUS } from "date-fns/locale";

import { formatDate } from "../../../src/utils/format-date.js";

describe("format-date", () => {
  describe("formatDate", () => {
    // ==========================================================================
    // Basic functionality
    // ==========================================================================
    describe("basic functionality", () => {
      it("should format Date object with default German format", () => {
        const date = new Date(2024, 0, 15); // January 15, 2024
        const result = formatDate(date);
        expect(result).toBe("15.01.2024");
      });

      it("should format ISO date string with default German format", () => {
        const result = formatDate("2024-03-20");
        expect(result).toBe("20.03.2024");
      });

      it("should format timestamp number with default German format", () => {
        const timestamp = new Date(2024, 5, 10).getTime(); // June 10, 2024
        const result = formatDate(timestamp);
        expect(result).toBe("10.06.2024");
      });

      it("should return empty string for falsy date values", () => {
        expect(formatDate("")).toBe("");
        // @ts-expect-error - testing null input
        expect(formatDate(null)).toBe("");
        // @ts-expect-error - testing undefined input
        expect(formatDate(undefined)).toBe("");
        expect(formatDate(0)).toBe("");
      });
    });

    // ==========================================================================
    // Custom format strings
    // ==========================================================================
    describe("custom format strings", () => {
      it("should format with custom ISO format", () => {
        const date = new Date(2024, 6, 4); // July 4, 2024
        const result = formatDate(date, { formatStr: "yyyy-MM-dd" });
        expect(result).toBe("2024-07-04");
      });

      it("should format with full date format", () => {
        const date = new Date(2024, 11, 25); // December 25, 2024
        const result = formatDate(date, { formatStr: "EEEE, MMMM d, yyyy" });
        // Default locale is German, so day name will be in German
        expect(result).toMatch(/Mittwoch.*Dezember.*25.*2024/);
      });

      it("should format with time", () => {
        const date = new Date(2024, 0, 1, 14, 30, 45);
        const result = formatDate(date, { formatStr: "dd.MM.yyyy HH:mm:ss" });
        expect(result).toBe("01.01.2024 14:30:45");
      });

      it("should format with short year", () => {
        const date = new Date(2024, 2, 15);
        const result = formatDate(date, { formatStr: "dd.MM.yy" });
        expect(result).toBe("15.03.24");
      });

      it("should format with month name", () => {
        const date = new Date(2024, 4, 20); // May 20, 2024
        const result = formatDate(date, { formatStr: "d. MMMM yyyy" });
        expect(result).toBe("20. Mai 2024");
      });
    });

    // ==========================================================================
    // Locale handling
    // ==========================================================================
    describe("locale handling", () => {
      it("should use German locale by default", () => {
        const date = new Date(2024, 0, 1); // January
        const result = formatDate(date, { formatStr: "MMMM" });
        expect(result).toBe("Januar");
      });

      it("should use English locale when specified", () => {
        const date = new Date(2024, 0, 1); // January
        const result = formatDate(date, { formatStr: "MMMM", locale: enUS });
        expect(result).toBe("January");
      });

      it("should format day of week in German by default", () => {
        const date = new Date(2024, 0, 1); // Monday
        const result = formatDate(date, { formatStr: "EEEE" });
        expect(result).toBe("Montag");
      });

      it("should format day of week in English when specified", () => {
        const date = new Date(2024, 0, 1); // Monday
        const result = formatDate(date, { formatStr: "EEEE", locale: enUS });
        expect(result).toBe("Monday");
      });
    });

    // ==========================================================================
    // Edge cases
    // ==========================================================================
    describe("edge cases", () => {
      it("should handle leap year date", () => {
        const date = new Date(2024, 1, 29); // February 29, 2024 (leap year)
        const result = formatDate(date);
        expect(result).toBe("29.02.2024");
      });

      it("should handle end of year", () => {
        const date = new Date(2024, 11, 31); // December 31, 2024
        const result = formatDate(date);
        expect(result).toBe("31.12.2024");
      });

      it("should handle beginning of year", () => {
        const date = new Date(2024, 0, 1); // January 1, 2024
        const result = formatDate(date);
        expect(result).toBe("01.01.2024");
      });

      it("should handle midnight time", () => {
        const date = new Date(2024, 5, 15, 0, 0, 0);
        const result = formatDate(date, { formatStr: "HH:mm" });
        expect(result).toBe("00:00");
      });

      it("should handle end of day time", () => {
        const date = new Date(2024, 5, 15, 23, 59, 59);
        const result = formatDate(date, { formatStr: "HH:mm:ss" });
        expect(result).toBe("23:59:59");
      });

      it("should handle dates far in the past", () => {
        const date = new Date(1900, 0, 1);
        const result = formatDate(date);
        expect(result).toBe("01.01.1900");
      });

      it("should handle dates in the future", () => {
        const date = new Date(2099, 11, 31);
        const result = formatDate(date);
        expect(result).toBe("31.12.2099");
      });
    });

    // ==========================================================================
    // String input parsing
    // ==========================================================================
    describe("string input parsing", () => {
      it("should parse ISO date string correctly", () => {
        const result = formatDate("2024-06-15T10:30:00.000Z", { formatStr: "yyyy-MM-dd" });
        expect(result).toBe("2024-06-15");
      });

      it("should parse date-only string", () => {
        const result = formatDate("2024-12-25");
        expect(result).toBe("25.12.2024");
      });
    });
  });
});
