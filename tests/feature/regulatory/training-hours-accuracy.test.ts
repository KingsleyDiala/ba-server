/**
 * Feature tests for training hours accuracy per FahrschAusbO.
 * Validates that all theory and special drive requirements
 * match German driving school regulations.
 */

import {
  THEORY_HOUR_SPLITS,
  SPECIAL_DRIVE_REQUIREMENTS,
  ALWAYS_EXTENSION_CLASSES,
  GRUNDSTOFF_HOURS,
  getGrundstoffRequirement,
} from "../../../src/utils/regulatory-helpers";

describe("Training Hours Accuracy (FahrschAusbO)", () => {
  // ============================================================
  // Theory hour totals per class
  // ============================================================

  describe("theory hour totals per FahrschAusbO §4", () => {
    const expectedTotals: [string, number][] = [
      // PKW
      ["B", 14],
      ["BF17", 14],
      ["BA", 14],
      ["B197", 14],
      ["B96", 2.5],
      ["BE", 0],
      ["B196", 4],
      // Motorcycle
      ["A", 16],
      ["A1", 16],
      ["A2", 16],
      ["AM", 14],
      ["MO", 6],
      // Truck
      ["C", 16],
      ["C1", 12],
      ["CE", 4],
      ["C1E", 4],
      // Bus
      ["D", 24],
      ["D1", 16],
      ["DE", 4],
      ["D1E", 4],
      // Tractor
      ["L", 14],
      ["T", 18],
    ];

    it.each(expectedTotals)(
      "%s: total theory hours = %d",
      (className, expectedTotal) => {
        const split = THEORY_HOUR_SPLITS[className];
        expect(split).toBeDefined();
        expect(split.grundstoff + split.zusatzstoff).toBe(expectedTotal);
      }
    );
  });

  // ============================================================
  // Grundstoff hours based on Ersterwerb vs Erweiterung
  // ============================================================

  describe("Grundstoff hours by acquisition type", () => {
    it("standalone classes (B, A, A1, A2, AM, L, T) use 12 Grundstoff for Ersterwerb", () => {
      const standaloneClasses = ["B", "BF17", "BA", "B197", "A", "A1", "A2", "AM", "L", "T"];
      for (const cls of standaloneClasses) {
        expect(THEORY_HOUR_SPLITS[cls].grundstoff).toBe(12);
      }
    });

    it("always-extension classes (C, C1, D, D1) use 6 Grundstoff", () => {
      for (const cls of ["C", "C1", "D", "D1"]) {
        expect(THEORY_HOUR_SPLITS[cls].grundstoff).toBe(6);
        expect(ALWAYS_EXTENSION_CLASSES.has(cls)).toBe(true);
      }
    });

    it("E-classes and Schlüsselzahlen have 0 Grundstoff", () => {
      const noGrundstoff = ["BE", "CE", "C1E", "DE", "D1E", "B96", "B196"];
      for (const cls of noGrundstoff) {
        expect(THEORY_HOUR_SPLITS[cls].grundstoff).toBe(0);
      }
    });

    it("MO (Mofa) has 6 Grundstoff (special case)", () => {
      expect(THEORY_HOUR_SPLITS["MO"].grundstoff).toBe(6);
      expect(THEORY_HOUR_SPLITS["MO"].zusatzstoff).toBe(0);
    });
  });

  // ============================================================
  // Zusatzstoff hours per class
  // ============================================================

  describe("Zusatzstoff hours per class", () => {
    const expectedZusatzstoff: [string, number][] = [
      ["B", 2],
      ["A", 4],
      ["A1", 4],
      ["A2", 4],
      ["AM", 2],
      ["C", 10],
      ["C1", 6],
      ["CE", 4],
      ["C1E", 4],
      ["D", 18],
      ["D1", 10],
      ["DE", 4],
      ["D1E", 4],
      ["L", 2],
      ["T", 6],
    ];

    it.each(expectedZusatzstoff)(
      "%s: Zusatzstoff = %d hours",
      (className, expected) => {
        expect(THEORY_HOUR_SPLITS[className].zusatzstoff).toBe(expected);
      }
    );
  });

  // ============================================================
  // Special drive requirements per FahrschAusbO Anlage 4
  // ============================================================

  describe("special drive requirements per Anlage 4", () => {
    const expectedDrives: [string, { rural: number; highway: number; night: number }][] = [
      ["B", { rural: 5, highway: 4, night: 3 }],
      ["BF17", { rural: 5, highway: 4, night: 3 }],
      ["BA", { rural: 5, highway: 4, night: 3 }],
      ["B197", { rural: 5, highway: 4, night: 3 }],
      ["BE", { rural: 3, highway: 1, night: 1 }],
      ["A", { rural: 5, highway: 4, night: 3 }],
      ["A1", { rural: 5, highway: 4, night: 3 }],
      ["A2", { rural: 5, highway: 4, night: 3 }],
      ["C", { rural: 5, highway: 2, night: 3 }],
      ["C1", { rural: 3, highway: 1, night: 1 }],
      ["CE", { rural: 5, highway: 2, night: 3 }],
      ["C1E", { rural: 3, highway: 1, night: 1 }],
      ["D", { rural: 8, highway: 4, night: 4 }],
      ["D1", { rural: 4, highway: 2, night: 2 }],
      ["DE", { rural: 4, highway: 2, night: 2 }],
      ["D1E", { rural: 3, highway: 1, night: 1 }],
    ];

    it.each(expectedDrives)(
      "%s: rural=%d, highway=%d, night=%d",
      (className, expected) => {
        const actual = SPECIAL_DRIVE_REQUIREMENTS[className];
        expect(actual).toBeDefined();
        expect(actual).toEqual(expected);
      }
    );

    it("total special drives for B = 12 (5+4+3)", () => {
      const b = SPECIAL_DRIVE_REQUIREMENTS["B"];
      expect(b.rural + b.highway + b.night).toBe(12);
    });

    it("total special drives for D = 16 (8+4+4) — highest of all classes", () => {
      const d = SPECIAL_DRIVE_REQUIREMENTS["D"];
      const total = d.rural + d.highway + d.night;
      expect(total).toBe(16);

      // Verify D has the most special drives
      for (const [, drives] of Object.entries(SPECIAL_DRIVE_REQUIREMENTS)) {
        const classTotal = drives.rural + drives.highway + drives.night;
        expect(classTotal).toBeLessThanOrEqual(total);
      }
    });
  });

  // ============================================================
  // Grundstoff requirement function
  // ============================================================

  describe("getGrundstoffRequirement", () => {
    it("Ersterwerb (first license) requires 12 Grundstoff Doppelstunden", () => {
      expect(getGrundstoffRequirement(false)).toBe(GRUNDSTOFF_HOURS.FIRST_ACQUISITION);
      expect(getGrundstoffRequirement(false)).toBe(12);
    });

    it("Erweiterung (extension) requires 6 Grundstoff Doppelstunden", () => {
      expect(getGrundstoffRequirement(true)).toBe(GRUNDSTOFF_HOURS.EXTENSION);
      expect(getGrundstoffRequirement(true)).toBe(6);
    });
  });

  // ============================================================
  // Cross-validation
  // ============================================================

  describe("cross-validation between theory and drive data", () => {
    it("all classes with special drives also have theory hour data", () => {
      for (const cls of Object.keys(SPECIAL_DRIVE_REQUIREMENTS)) {
        expect(THEORY_HOUR_SPLITS[cls]).toBeDefined();
      }
    });

    it("BE has 0 theory but still has special drives", () => {
      expect(THEORY_HOUR_SPLITS["BE"].grundstoff + THEORY_HOUR_SPLITS["BE"].zusatzstoff).toBe(0);
      expect(SPECIAL_DRIVE_REQUIREMENTS["BE"]).toBeDefined();
      expect(SPECIAL_DRIVE_REQUIREMENTS["BE"].rural).toBeGreaterThan(0);
    });

    it("B96 and B196 have no special drive requirements", () => {
      expect(SPECIAL_DRIVE_REQUIREMENTS["B96"]).toBeUndefined();
      expect(SPECIAL_DRIVE_REQUIREMENTS["B196"]).toBeUndefined();
    });
  });
});
