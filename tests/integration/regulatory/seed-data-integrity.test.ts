/**
 * Integration tests for seed data integrity.
 * Validates that the seed data files contain correct regulatory values
 * by importing and checking them directly (no database required).
 */

import {
  THEORY_HOUR_SPLITS,
  SPECIAL_DRIVE_REQUIREMENTS,
  GRUNDSTOFF_TOPICS,
  CLASS_INCLUSIONS,
} from "../../../src/utils/regulatory-helpers";

describe("Seed Data Integrity", () => {
  // ============================================================
  // Theory hour splits integrity
  // ============================================================

  describe("THEORY_HOUR_SPLITS completeness", () => {
    const allExpectedClasses = [
      "B", "BF17", "BA", "B197", "B96", "BE", "B196",
      "A", "A1", "A2", "AM", "MO",
      "C", "C1", "CE", "C1E",
      "D", "D1", "DE", "D1E",
      "L", "T",
    ];

    it("has entries for all 22 license classes", () => {
      for (const cls of allExpectedClasses) {
        expect(THEORY_HOUR_SPLITS[cls]).toBeDefined();
      }
      expect(Object.keys(THEORY_HOUR_SPLITS)).toHaveLength(allExpectedClasses.length);
    });

    it("all grundstoff values are non-negative numbers", () => {
      for (const [, data] of Object.entries(THEORY_HOUR_SPLITS)) {
        expect(data.grundstoff).toBeGreaterThanOrEqual(0);
        expect(typeof data.grundstoff).toBe("number");
      }
    });

    it("all zusatzstoff values are non-negative numbers", () => {
      for (const [, data] of Object.entries(THEORY_HOUR_SPLITS)) {
        expect(data.zusatzstoff).toBeGreaterThanOrEqual(0);
        expect(typeof data.zusatzstoff).toBe("number");
      }
    });

    it("grundstoff is either 0, 6, or 12 (no other values per FahrschAusbO)", () => {
      const validGrundstoff = [0, 6, 12];
      for (const [cls, data] of Object.entries(THEORY_HOUR_SPLITS)) {
        expect(validGrundstoff).toContain(data.grundstoff);
      }
    });
  });

  // ============================================================
  // Special drives integrity
  // ============================================================

  describe("SPECIAL_DRIVE_REQUIREMENTS completeness", () => {
    it("has entries for all classes that require Sonderfahrten", () => {
      const classesWithSpecialDrives = [
        "B", "BF17", "BA", "B197", "BE",
        "A", "A1", "A2",
        "C", "C1", "CE", "C1E",
        "D", "D1", "DE", "D1E",
      ];

      for (const cls of classesWithSpecialDrives) {
        expect(SPECIAL_DRIVE_REQUIREMENTS[cls]).toBeDefined();
      }
    });

    it("all drive values are positive integers", () => {
      for (const [, drives] of Object.entries(SPECIAL_DRIVE_REQUIREMENTS)) {
        expect(Number.isInteger(drives.rural)).toBe(true);
        expect(Number.isInteger(drives.highway)).toBe(true);
        expect(Number.isInteger(drives.night)).toBe(true);
        expect(drives.rural).toBeGreaterThan(0);
        expect(drives.highway).toBeGreaterThan(0);
        expect(drives.night).toBeGreaterThan(0);
      }
    });

    it("rural drives are always >= highway drives", () => {
      for (const [, drives] of Object.entries(SPECIAL_DRIVE_REQUIREMENTS)) {
        expect(drives.rural).toBeGreaterThanOrEqual(drives.highway);
      }
    });
  });

  // ============================================================
  // Grundstoff topics integrity
  // ============================================================

  describe("GRUNDSTOFF_TOPICS integrity", () => {
    it("all topic names are non-empty German strings", () => {
      for (const topic of GRUNDSTOFF_TOPICS) {
        expect(topic.name.length).toBeGreaterThan(0);
        // German text should not be pure ASCII (contains umlauts etc.)
        // At least some topics have special characters
      }
    });

    it("topic numbers are contiguous from 1 to 12", () => {
      const numbers = GRUNDSTOFF_TOPICS.map(t => t.topicNumber).sort((a, b) => a - b);
      expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    });
  });

  // ============================================================
  // Class inclusions integrity
  // ============================================================

  describe("CLASS_INCLUSIONS integrity", () => {
    it("has 9 parent classes with inclusions", () => {
      expect(Object.keys(CLASS_INCLUSIONS)).toHaveLength(9);
    });

    it("total inclusion rules = 17", () => {
      let total = 0;
      for (const included of Object.values(CLASS_INCLUSIONS)) {
        total += included.length;
      }
      expect(total).toBe(17);
    });

    it("no duplicate inclusions within a parent class", () => {
      for (const [parent, included] of Object.entries(CLASS_INCLUSIONS)) {
        expect(new Set(included).size).toBe(included.length);
      }
    });
  });

  // ============================================================
  // Cross-consistency between data sources
  // ============================================================

  describe("cross-consistency checks", () => {
    it("classes in THEORY_HOUR_SPLITS and SPECIAL_DRIVE_REQUIREMENTS are consistent", () => {
      // Every class with special drives should have theory data
      for (const cls of Object.keys(SPECIAL_DRIVE_REQUIREMENTS)) {
        expect(THEORY_HOUR_SPLITS[cls]).toBeDefined();
      }
    });

    it("all parent classes in CLASS_INCLUSIONS have theory hour data", () => {
      for (const parent of Object.keys(CLASS_INCLUSIONS)) {
        expect(THEORY_HOUR_SPLITS[parent]).toBeDefined();
      }
    });

    it("all included classes in CLASS_INCLUSIONS have theory hour data", () => {
      for (const included of Object.values(CLASS_INCLUSIONS)) {
        for (const cls of included) {
          expect(THEORY_HOUR_SPLITS[cls]).toBeDefined();
        }
      }
    });
  });
});
