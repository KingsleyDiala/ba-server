/**
 * Feature tests for regulatory enforcement logic.
 * Tests the pure validation functions and constants that enforce
 * German driving school regulations in the business logic layer.
 */

import {
  validateTheoryLessonDuration,
  validateSigningWindow,
  SIGN_WINDOW_DAYS,
} from "../../../src/services/db/fahrschule/regulatoryValidationService";

import {
  MAX_THEORY_LESSONS_PER_DAY,
  LESSON_DURATION,
  THEORY_HOUR_SPLITS,
  SPECIAL_DRIVE_REQUIREMENTS,
  ALWAYS_EXTENSION_CLASSES,
  getGrundstoffRequirement,
} from "../../../src/utils/regulatory-helpers";

// =============================================================================
// FahrschAusbO §3.1: Max 2 Doppelstunden per day
// =============================================================================

describe("FahrschAusbO §3.1 — Max theory lessons per day", () => {
  it("allows maximum 2 theory lessons per day", () => {
    expect(MAX_THEORY_LESSONS_PER_DAY).toBe(2);
  });

  it("theory Doppelstunde is 90 minutes", () => {
    expect(LESSON_DURATION.THEORY_DOPPELSTUNDE).toBe(90);
  });

  it("max daily theory time = 180 minutes (2 × 90 min)", () => {
    expect(MAX_THEORY_LESSONS_PER_DAY * LESSON_DURATION.THEORY_DOPPELSTUNDE).toBe(180);
  });
});

// =============================================================================
// FahrschAusbO §4: Theory lesson duration
// =============================================================================

describe("FahrschAusbO §4 — Theory lesson duration", () => {
  it("accepts exactly 90-minute theory lessons", () => {
    const start = new Date("2026-03-10T18:00:00");
    const end = new Date("2026-03-10T19:30:00");
    expect(() => validateTheoryLessonDuration(start, end)).not.toThrow();
  });

  it("rejects lessons shorter than a Doppelstunde", () => {
    // 60 minutes — not a Doppelstunde
    expect(() =>
      validateTheoryLessonDuration(
        new Date("2026-03-10T18:00:00"),
        new Date("2026-03-10T19:00:00")
      )
    ).toThrow();

    // 45 minutes — a practical unit, not theory
    expect(() =>
      validateTheoryLessonDuration(
        new Date("2026-03-10T18:00:00"),
        new Date("2026-03-10T18:45:00")
      )
    ).toThrow();
  });

  it("rejects lessons longer than a Doppelstunde", () => {
    // 120 minutes — too long
    expect(() =>
      validateTheoryLessonDuration(
        new Date("2026-03-10T18:00:00"),
        new Date("2026-03-10T20:00:00")
      )
    ).toThrow();

    // 180 minutes — should be 2 separate lessons
    expect(() =>
      validateTheoryLessonDuration(
        new Date("2026-03-10T18:00:00"),
        new Date("2026-03-10T21:00:00")
      )
    ).toThrow();
  });
});

// =============================================================================
// Attendance signing window
// =============================================================================

describe("Attendance signing window", () => {
  it("window is 14 days by default", () => {
    expect(SIGN_WINDOW_DAYS).toBe(14);
  });

  it("accepts signing within the window", () => {
    // 7 days ago — well within window
    const lessonDate = new Date();
    lessonDate.setDate(lessonDate.getDate() - 7);
    expect(() => validateSigningWindow(lessonDate)).not.toThrow();
  });

  it("rejects signing outside the window", () => {
    // 20 days ago — outside window
    const lessonDate = new Date();
    lessonDate.setDate(lessonDate.getDate() - 20);
    expect(() => validateSigningWindow(lessonDate)).toThrow();
  });
});

// =============================================================================
// FahrschAusbO §4: Grundstoff requirements
// =============================================================================

describe("FahrschAusbO §4 — Grundstoff requirements", () => {
  it("Ersterwerb (first license) requires 12 Grundstoff Doppelstunden", () => {
    expect(getGrundstoffRequirement(false)).toBe(12);
  });

  it("Erweiterung (extension) requires 6 Grundstoff Doppelstunden", () => {
    expect(getGrundstoffRequirement(true)).toBe(6);
  });

  it("always-extension classes consistently use 6 Grundstoff", () => {
    for (const cls of ALWAYS_EXTENSION_CLASSES) {
      const split = THEORY_HOUR_SPLITS[cls];
      if (split && split.grundstoff > 0) {
        expect(split.grundstoff).toBe(6);
      }
    }
  });
});

// =============================================================================
// Cross-regulation consistency
// =============================================================================

describe("cross-regulation consistency", () => {
  it("every class with theory hours has a valid grundstoff/zusatzstoff split", () => {
    for (const [cls, split] of Object.entries(THEORY_HOUR_SPLITS)) {
      const total = split.grundstoff + split.zusatzstoff;
      expect(total).toBeGreaterThanOrEqual(0);
      // grundstoff is always 0, 6, or 12
      expect([0, 6, 12]).toContain(split.grundstoff);
    }
  });

  it("every class with special drives has a positive total", () => {
    for (const [cls, drives] of Object.entries(SPECIAL_DRIVE_REQUIREMENTS)) {
      const total = drives.rural + drives.highway + drives.night;
      expect(total).toBeGreaterThan(0);
    }
  });

  it("practical unit (45 min) and theory Doppelstunde (90 min) are distinct", () => {
    expect(LESSON_DURATION.PRACTICAL_UNIT).not.toBe(LESSON_DURATION.THEORY_DOPPELSTUNDE);
    expect(LESSON_DURATION.THEORY_DOPPELSTUNDE).toBe(2 * LESSON_DURATION.PRACTICAL_UNIT);
  });
});
