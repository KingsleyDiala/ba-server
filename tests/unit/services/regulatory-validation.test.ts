/**
 * Unit tests for regulatoryValidationService.ts
 * Tests the pure validation functions (no DB required).
 */

import {
  validateTheoryLessonDuration,
  validateSigningWindow,
  SIGN_WINDOW_DAYS,
} from "../../../src/services/db/fahrschule/regulatoryValidationService";

// =============================================================================
// validateTheoryLessonDuration
// =============================================================================

describe("validateTheoryLessonDuration", () => {
  it("accepts a 90-minute lesson", () => {
    const start = new Date("2026-03-10T18:00:00");
    const end = new Date("2026-03-10T19:30:00");
    expect(() => validateTheoryLessonDuration(start, end)).not.toThrow();
  });

  it("accepts a 90-minute lesson with string dates", () => {
    expect(() =>
      validateTheoryLessonDuration("2026-03-10T18:00:00", "2026-03-10T19:30:00")
    ).not.toThrow();
  });

  it("rejects a 60-minute lesson", () => {
    const start = new Date("2026-03-10T18:00:00");
    const end = new Date("2026-03-10T19:00:00");
    expect(() => validateTheoryLessonDuration(start, end)).toThrow();
  });

  it("rejects a 120-minute lesson", () => {
    const start = new Date("2026-03-10T18:00:00");
    const end = new Date("2026-03-10T20:00:00");
    expect(() => validateTheoryLessonDuration(start, end)).toThrow();
  });

  it("rejects a 45-minute lesson (practical unit, not theory)", () => {
    const start = new Date("2026-03-10T18:00:00");
    const end = new Date("2026-03-10T18:45:00");
    expect(() => validateTheoryLessonDuration(start, end)).toThrow();
  });

  it("allows 1-minute tolerance for rounding", () => {
    // 89 minutes — within 1-minute tolerance
    const start = new Date("2026-03-10T18:00:00");
    const end = new Date("2026-03-10T19:29:00");
    expect(() => validateTheoryLessonDuration(start, end)).not.toThrow();
  });

  it("allows 91 minutes (within 1-minute tolerance)", () => {
    const start = new Date("2026-03-10T18:00:00");
    const end = new Date("2026-03-10T19:31:00");
    expect(() => validateTheoryLessonDuration(start, end)).not.toThrow();
  });

  it("throws with descriptive error message", () => {
    const start = new Date("2026-03-10T18:00:00");
    const end = new Date("2026-03-10T19:00:00");
    expect(() => validateTheoryLessonDuration(start, end, "en")).toThrow(/90/);
  });
});

// =============================================================================
// validateSigningWindow
// =============================================================================

describe("validateSigningWindow", () => {
  it("allows signing immediately after lesson", () => {
    const lessonEnd = new Date();
    expect(() => validateSigningWindow(lessonEnd)).not.toThrow();
  });

  it("allows signing 1 day after lesson", () => {
    const lessonEnd = new Date();
    lessonEnd.setDate(lessonEnd.getDate() - 1);
    expect(() => validateSigningWindow(lessonEnd)).not.toThrow();
  });

  it("allows signing on the last day of the window", () => {
    const lessonEnd = new Date();
    lessonEnd.setDate(lessonEnd.getDate() - (SIGN_WINDOW_DAYS - 1));
    expect(() => validateSigningWindow(lessonEnd)).not.toThrow();
  });

  it("rejects signing after the window expires", () => {
    const lessonEnd = new Date();
    lessonEnd.setDate(lessonEnd.getDate() - (SIGN_WINDOW_DAYS + 1));
    expect(() => validateSigningWindow(lessonEnd)).toThrow();
  });

  it("rejects signing 30 days after lesson", () => {
    const lessonEnd = new Date();
    lessonEnd.setDate(lessonEnd.getDate() - 30);
    expect(() => validateSigningWindow(lessonEnd)).toThrow();
  });

  it("has a default window of 14 days", () => {
    expect(SIGN_WINDOW_DAYS).toBe(14);
  });

  it("works with string dates", () => {
    const recent = new Date();
    recent.setHours(recent.getHours() - 1);
    expect(() => validateSigningWindow(recent.toISOString())).not.toThrow();
  });

  it("throws with descriptive error message about signing window", () => {
    const old = new Date();
    old.setDate(old.getDate() - 30);
    expect(() => validateSigningWindow(old, "en")).toThrow(/signing_window_expired/);
  });
});
