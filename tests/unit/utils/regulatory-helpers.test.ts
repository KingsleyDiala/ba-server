/**
 * Unit tests for regulatory-helpers.ts
 * Tests pure utility functions against German driving regulations.
 */

import {
  GRUNDSTOFF_TOPICS,
  GRUNDSTOFF_NAMES,
  GRUNDSTOFF_HOURS,
  CLASS_INCLUSIONS,
  THEORY_HOUR_SPLITS,
  SPECIAL_DRIVE_REQUIREMENTS,
  ALWAYS_EXTENSION_CLASSES,
  SCHLUESSELZAHL_CLASSES,
  MAX_THEORY_LESSONS_PER_DAY,
  LESSON_DURATION,
  B197_REQUIREMENTS,
  D_CLASS_THEORY_BY_PREREQUISITE,
  D_CLASS_DRIVES_BY_PREREQUISITE,
  isGrundstoff,
  getTopicNumber,
  classifyChapter,
  getDirectIncludedClasses,
  getAllIncludedClasses,
  getClassesIncluding,
  getGrundstoffRequirement,
} from "../../../src/utils/regulatory-helpers";

import { ChapterType } from "@prisma/client";

// ============================================================
// Constants
// ============================================================

describe("GRUNDSTOFF_TOPICS", () => {
  it("contains exactly 12 topics per FahrschAusbO Anlage 1", () => {
    expect(GRUNDSTOFF_TOPICS).toHaveLength(12);
  });

  it("has topic numbers 1 through 12 in order", () => {
    const numbers = GRUNDSTOFF_TOPICS.map(t => t.topicNumber);
    expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it("has unique topic names", () => {
    const names = GRUNDSTOFF_TOPICS.map(t => t.name);
    expect(new Set(names).size).toBe(12);
  });

  it("includes key mandatory topics", () => {
    const names = GRUNDSTOFF_TOPICS.map(t => t.name);
    expect(names).toContain("Persönliche Voraussetzungen");
    expect(names).toContain("Verkehrsrecht");
    expect(names).toContain("Vorfahrtsregeln");
    expect(names).toContain("Umweltbewusstes Fahren");
  });
});

describe("GRUNDSTOFF_HOURS", () => {
  it("requires 12 hours for first acquisition (Ersterwerb)", () => {
    expect(GRUNDSTOFF_HOURS.FIRST_ACQUISITION).toBe(12);
  });

  it("requires 6 hours for extension (Erweiterung)", () => {
    expect(GRUNDSTOFF_HOURS.EXTENSION).toBe(6);
  });
});

describe("MAX_THEORY_LESSONS_PER_DAY", () => {
  it("limits to 2 Doppelstunden per day per FahrschAusbO", () => {
    expect(MAX_THEORY_LESSONS_PER_DAY).toBe(2);
  });
});

describe("LESSON_DURATION", () => {
  it("sets theory Doppelstunde to 90 minutes", () => {
    expect(LESSON_DURATION.THEORY_DOPPELSTUNDE).toBe(90);
  });

  it("sets practical unit to 45 minutes", () => {
    expect(LESSON_DURATION.PRACTICAL_UNIT).toBe(45);
  });
});

// ============================================================
// CLASS_INCLUSIONS per §6 FeV
// ============================================================

describe("CLASS_INCLUSIONS", () => {
  it("B includes AM and L per §6 Abs. 3 Nr. 4 FeV", () => {
    expect(CLASS_INCLUSIONS["B"]).toEqual(expect.arrayContaining(["AM", "L"]));
  });

  it("A includes A2, A1, and AM per §6 Abs. 3 Nr. 3 FeV", () => {
    expect(CLASS_INCLUSIONS["A"]).toEqual(expect.arrayContaining(["A2", "A1", "AM"]));
  });

  it("A1 includes AM per §6 Abs. 3 Nr. 1 FeV", () => {
    expect(CLASS_INCLUSIONS["A1"]).toEqual(expect.arrayContaining(["AM"]));
  });

  it("A2 includes A1 and AM per §6 Abs. 3 Nr. 2 FeV", () => {
    expect(CLASS_INCLUSIONS["A2"]).toEqual(expect.arrayContaining(["A1", "AM"]));
  });

  it("C includes C1 per §6 Abs. 3 Nr. 5 FeV", () => {
    expect(CLASS_INCLUSIONS["C"]).toEqual(["C1"]);
  });

  it("CE includes C1E, BE, and T per §6 Abs. 3 Nr. 6 FeV", () => {
    expect(CLASS_INCLUSIONS["CE"]).toEqual(expect.arrayContaining(["C1E", "BE", "T"]));
  });

  it("D includes D1 per §6 Abs. 3 Nr. 7 FeV", () => {
    expect(CLASS_INCLUSIONS["D"]).toEqual(["D1"]);
  });

  it("DE includes D1E and BE per §6 Abs. 3 Nr. 8 FeV", () => {
    expect(CLASS_INCLUSIONS["DE"]).toEqual(expect.arrayContaining(["D1E", "BE"]));
  });

  it("T includes AM and L per §6 Abs. 3 Nr. 9 FeV", () => {
    expect(CLASS_INCLUSIONS["T"]).toEqual(expect.arrayContaining(["AM", "L"]));
  });
});

// ============================================================
// THEORY_HOUR_SPLITS per FahrschAusbO §4
// ============================================================

describe("THEORY_HOUR_SPLITS", () => {
  it("B class: 12 Grundstoff + 2 Zusatzstoff = 14 total", () => {
    const b = THEORY_HOUR_SPLITS["B"];
    expect(b.grundstoff).toBe(12);
    expect(b.zusatzstoff).toBe(2);
    expect(b.grundstoff + b.zusatzstoff).toBe(14);
  });

  it("A/A1/A2 classes: 12 Grundstoff + 4 Zusatzstoff = 16 total", () => {
    for (const cls of ["A", "A1", "A2"]) {
      const data = THEORY_HOUR_SPLITS[cls];
      expect(data.grundstoff).toBe(12);
      expect(data.zusatzstoff).toBe(4);
      expect(data.grundstoff + data.zusatzstoff).toBe(16);
    }
  });

  it("AM class: 12 Grundstoff + 2 Zusatzstoff = 14 total", () => {
    const am = THEORY_HOUR_SPLITS["AM"];
    expect(am.grundstoff).toBe(12);
    expect(am.zusatzstoff).toBe(2);
  });

  it("C class: 6 Grundstoff + 10 Zusatzstoff = 16 total (always Erweiterung)", () => {
    const c = THEORY_HOUR_SPLITS["C"];
    expect(c.grundstoff).toBe(6);
    expect(c.zusatzstoff).toBe(10);
    expect(c.grundstoff + c.zusatzstoff).toBe(16);
  });

  it("D class: 6 Grundstoff + 18 Zusatzstoff = 24 total (always Erweiterung)", () => {
    const d = THEORY_HOUR_SPLITS["D"];
    expect(d.grundstoff).toBe(6);
    expect(d.zusatzstoff).toBe(18);
    expect(d.grundstoff + d.zusatzstoff).toBe(24);
  });

  it("BE class: 0 theory hours (practical-only trailer extension)", () => {
    const be = THEORY_HOUR_SPLITS["BE"];
    expect(be.grundstoff).toBe(0);
    expect(be.zusatzstoff).toBe(0);
  });

  it("B96 Schlüsselzahl: 0 Grundstoff + 2.5 Zusatzstoff", () => {
    const b96 = THEORY_HOUR_SPLITS["B96"];
    expect(b96.grundstoff).toBe(0);
    expect(b96.zusatzstoff).toBe(2.5);
  });

  it("all theory splits sum correctly (grundstoff + zusatzstoff)", () => {
    for (const [cls, data] of Object.entries(THEORY_HOUR_SPLITS)) {
      const sum = data.grundstoff + data.zusatzstoff;
      // MO is special: 6 Grundstoff + 0 Zusatzstoff = 6
      expect(sum).toBeGreaterThanOrEqual(0);
      // Verify the sum is a reasonable number
      expect(sum).toBeLessThanOrEqual(24);
    }
  });

  it("extension classes (C, C1, D, D1) have 6 Grundstoff hours", () => {
    for (const cls of ["C", "C1", "D", "D1"]) {
      expect(THEORY_HOUR_SPLITS[cls].grundstoff).toBe(6);
    }
  });

  it("E-classes (CE, C1E, DE, D1E) have 0 Grundstoff hours", () => {
    for (const cls of ["CE", "C1E", "DE", "D1E"]) {
      expect(THEORY_HOUR_SPLITS[cls].grundstoff).toBe(0);
    }
  });
});

// ============================================================
// SPECIAL_DRIVE_REQUIREMENTS per FahrschAusbO Anlage 4
// ============================================================

describe("SPECIAL_DRIVE_REQUIREMENTS", () => {
  it("B class: 5 rural, 4 highway, 3 night drives", () => {
    const b = SPECIAL_DRIVE_REQUIREMENTS["B"];
    expect(b).toEqual({ rural: 5, highway: 4, night: 3 });
  });

  it("C class: 5 rural, 2 highway, 3 night drives", () => {
    const c = SPECIAL_DRIVE_REQUIREMENTS["C"];
    expect(c).toEqual({ rural: 5, highway: 2, night: 3 });
  });

  it("D class: 8 rural, 4 highway, 4 night drives (highest requirements)", () => {
    const d = SPECIAL_DRIVE_REQUIREMENTS["D"];
    expect(d).toEqual({ rural: 8, highway: 4, night: 4 });
  });

  it("BE trailer extension: 3 rural, 1 highway, 1 night", () => {
    const be = SPECIAL_DRIVE_REQUIREMENTS["BE"];
    expect(be).toEqual({ rural: 3, highway: 1, night: 1 });
  });

  it("all B variants have same special drive requirements", () => {
    const bDrives = SPECIAL_DRIVE_REQUIREMENTS["B"];
    for (const cls of ["BF17", "BA", "B197"]) {
      expect(SPECIAL_DRIVE_REQUIREMENTS[cls]).toEqual(bDrives);
    }
  });

  it("all motorcycle classes (A, A1, A2) have same special drive requirements", () => {
    const aDrives = SPECIAL_DRIVE_REQUIREMENTS["A"];
    expect(SPECIAL_DRIVE_REQUIREMENTS["A1"]).toEqual(aDrives);
    expect(SPECIAL_DRIVE_REQUIREMENTS["A2"]).toEqual(aDrives);
  });
});

// ============================================================
// ALWAYS_EXTENSION_CLASSES and SCHLUESSELZAHL_CLASSES
// ============================================================

describe("ALWAYS_EXTENSION_CLASSES", () => {
  it("includes all classes that require B as prerequisite", () => {
    const expected = ["BE", "B96", "C", "C1", "CE", "C1E", "D", "D1", "DE", "D1E"];
    for (const cls of expected) {
      expect(ALWAYS_EXTENSION_CLASSES.has(cls)).toBe(true);
    }
  });

  it("does not include B, A, AM, or T (standalone classes)", () => {
    for (const cls of ["B", "A", "A1", "A2", "AM", "T", "L"]) {
      expect(ALWAYS_EXTENSION_CLASSES.has(cls)).toBe(false);
    }
  });
});

describe("SCHLUESSELZAHL_CLASSES", () => {
  it("contains B96, B196, and B197", () => {
    expect(SCHLUESSELZAHL_CLASSES.has("B96")).toBe(true);
    expect(SCHLUESSELZAHL_CLASSES.has("B196")).toBe(true);
    expect(SCHLUESSELZAHL_CLASSES.has("B197")).toBe(true);
  });

  it("does not contain regular classes", () => {
    expect(SCHLUESSELZAHL_CLASSES.has("B")).toBe(false);
    expect(SCHLUESSELZAHL_CLASSES.has("A")).toBe(false);
  });
});

// ============================================================
// B197 Requirements per Anlage 7 Nr. 13 FeV
// ============================================================

describe("B197_REQUIREMENTS", () => {
  it("requires 10 manual transmission hours (Schaltstunden)", () => {
    expect(B197_REQUIREMENTS.MANUAL_TRANSMISSION_HOURS).toBe(10);
  });

  it("requires 1 competency test (Schaltkompetenzprüfung)", () => {
    expect(B197_REQUIREMENTS.MANUAL_COMPETENCY_TESTS).toBe(1);
  });
});

// ============================================================
// D-Class Dynamic Requirements per FahrschAusbO Anlage 2.1
// ============================================================

describe("D_CLASS_THEORY_BY_PREREQUISITE", () => {
  it("has entries for D and D1 classes", () => {
    expect(D_CLASS_THEORY_BY_PREREQUISITE).toHaveProperty("D");
    expect(D_CLASS_THEORY_BY_PREREQUISITE).toHaveProperty("D1");
  });

  it("each D-class has B, C, and C1 prerequisite entries", () => {
    for (const dClass of ["D", "D1"]) {
      expect(D_CLASS_THEORY_BY_PREREQUISITE[dClass]).toHaveProperty("B");
      expect(D_CLASS_THEORY_BY_PREREQUISITE[dClass]).toHaveProperty("C");
      expect(D_CLASS_THEORY_BY_PREREQUISITE[dClass]).toHaveProperty("C1");
    }
  });

  it("D from B: 6 Grundstoff + 18 Zusatzstoff (full requirement)", () => {
    expect(D_CLASS_THEORY_BY_PREREQUISITE.D.B).toEqual({ grundstoff: 6, zusatzstoff: 18 });
  });

  it("D from C: 6 Grundstoff + 12 Zusatzstoff (reduced — overlapping content)", () => {
    expect(D_CLASS_THEORY_BY_PREREQUISITE.D.C).toEqual({ grundstoff: 6, zusatzstoff: 12 });
  });

  it("D from C1: 6 Grundstoff + 14 Zusatzstoff (intermediate reduction)", () => {
    expect(D_CLASS_THEORY_BY_PREREQUISITE.D.C1).toEqual({ grundstoff: 6, zusatzstoff: 14 });
  });

  it("D1 from B: 6 Grundstoff + 10 Zusatzstoff", () => {
    expect(D_CLASS_THEORY_BY_PREREQUISITE.D1.B).toEqual({ grundstoff: 6, zusatzstoff: 10 });
  });

  it("D1 from C: 6 Grundstoff + 4 Zusatzstoff (most reduced)", () => {
    expect(D_CLASS_THEORY_BY_PREREQUISITE.D1.C).toEqual({ grundstoff: 6, zusatzstoff: 4 });
  });

  it("all D-class Grundstoff is always 6 (always extension)", () => {
    for (const dClass of ["D", "D1"]) {
      for (const prereq of ["B", "C", "C1"]) {
        expect(D_CLASS_THEORY_BY_PREREQUISITE[dClass][prereq].grundstoff).toBe(6);
      }
    }
  });

  it("C prerequisite always gives fewer Zusatzstoff than B prerequisite", () => {
    for (const dClass of ["D", "D1"]) {
      expect(D_CLASS_THEORY_BY_PREREQUISITE[dClass].C.zusatzstoff).toBeLessThan(
        D_CLASS_THEORY_BY_PREREQUISITE[dClass].B.zusatzstoff
      );
    }
  });
});

describe("D_CLASS_DRIVES_BY_PREREQUISITE", () => {
  it("has entries for D and D1 classes", () => {
    expect(D_CLASS_DRIVES_BY_PREREQUISITE).toHaveProperty("D");
    expect(D_CLASS_DRIVES_BY_PREREQUISITE).toHaveProperty("D1");
  });

  it("D from B: 8 rural, 4 highway, 4 night (full requirement)", () => {
    expect(D_CLASS_DRIVES_BY_PREREQUISITE.D.B).toEqual({ rural: 8, highway: 4, night: 4 });
  });

  it("D from C: 4 rural, 2 highway, 2 night (reduced)", () => {
    expect(D_CLASS_DRIVES_BY_PREREQUISITE.D.C).toEqual({ rural: 4, highway: 2, night: 2 });
  });

  it("D1 from C: minimal drives (2 rural, 1 highway, 1 night)", () => {
    expect(D_CLASS_DRIVES_BY_PREREQUISITE.D1.C).toEqual({ rural: 2, highway: 1, night: 1 });
  });

  it("C prerequisite always gives fewer drives than B prerequisite", () => {
    for (const dClass of ["D", "D1"]) {
      const fromC = D_CLASS_DRIVES_BY_PREREQUISITE[dClass].C;
      const fromB = D_CLASS_DRIVES_BY_PREREQUISITE[dClass].B;
      expect(fromC.rural).toBeLessThanOrEqual(fromB.rural);
      expect(fromC.highway).toBeLessThanOrEqual(fromB.highway);
      expect(fromC.night).toBeLessThanOrEqual(fromB.night);
    }
  });
});

// ============================================================
// Functions
// ============================================================

describe("isGrundstoff", () => {
  it("returns true for all 12 Grundstoff topic names", () => {
    for (const topic of GRUNDSTOFF_TOPICS) {
      expect(isGrundstoff(topic.name)).toBe(true);
    }
  });

  it("returns false for Zusatzstoff topic names", () => {
    expect(isGrundstoff("Technische Bedingungen")).toBe(false);
    expect(isGrundstoff("Fahren mit Solokraftfahrzeugen")).toBe(false);
    expect(isGrundstoff("Something random")).toBe(false);
  });

  it("is case-sensitive", () => {
    expect(isGrundstoff("verkehrsrecht")).toBe(false);
    expect(isGrundstoff("VERKEHRSRECHT")).toBe(false);
  });
});

describe("getTopicNumber", () => {
  it("returns correct topic number for each Grundstoff topic", () => {
    expect(getTopicNumber("Persönliche Voraussetzungen")).toBe(1);
    expect(getTopicNumber("Risikofaktoren")).toBe(2);
    expect(getTopicNumber("Verkehrsrecht")).toBe(3);
    expect(getTopicNumber("Verkehrszeichen")).toBe(4);
    expect(getTopicNumber("Vorfahrtsregeln")).toBe(5);
    expect(getTopicNumber("Geschwindigkeit und Abstand")).toBe(6);
    expect(getTopicNumber("Andere Verkehrsteilnehmer")).toBe(7);
    expect(getTopicNumber("Fahrtechniken")).toBe(8);
    expect(getTopicNumber("Fahrzeugtechnik")).toBe(9);
    expect(getTopicNumber("Umweltbewusstes Fahren")).toBe(10);
    expect(getTopicNumber("Unfallverhalten")).toBe(11);
    expect(getTopicNumber("Besondere Situationen")).toBe(12);
  });

  it("returns null for Zusatzstoff topics", () => {
    expect(getTopicNumber("Technische Bedingungen")).toBeNull();
    expect(getTopicNumber("Unknown Topic")).toBeNull();
  });
});

describe("classifyChapter", () => {
  it("classifies Grundstoff chapters with correct type and topic number", () => {
    const result = classifyChapter("Verkehrsrecht");
    expect(result.type).toBe(ChapterType.GRUNDSTOFF);
    expect(result.topicNumber).toBe(3);
  });

  it("classifies Zusatzstoff chapters with null topic number", () => {
    const result = classifyChapter("Technische Bedingungen");
    expect(result.type).toBe(ChapterType.ZUSATZSTOFF);
    expect(result.topicNumber).toBeNull();
  });
});

describe("getDirectIncludedClasses", () => {
  it("returns direct inclusions for B", () => {
    expect(getDirectIncludedClasses("B")).toEqual(expect.arrayContaining(["AM", "L"]));
  });

  it("returns empty array for unknown class", () => {
    expect(getDirectIncludedClasses("UNKNOWN")).toEqual([]);
  });

  it("returns empty array for AM (includes nothing)", () => {
    expect(getDirectIncludedClasses("AM")).toEqual([]);
  });
});

describe("getAllIncludedClasses", () => {
  it("resolves transitive inclusions for A", () => {
    const included = getAllIncludedClasses("A");
    expect(included).toContain("A2");
    expect(included).toContain("A1");
    expect(included).toContain("AM");
  });

  it("resolves transitive inclusions for CE", () => {
    const included = getAllIncludedClasses("CE");
    expect(included).toContain("C1E");
    expect(included).toContain("BE");
    expect(included).toContain("T");
    // T includes AM and L transitively
    expect(included).toContain("AM");
    expect(included).toContain("L");
  });

  it("returns empty array for classes with no inclusions", () => {
    expect(getAllIncludedClasses("AM")).toEqual([]);
    expect(getAllIncludedClasses("L")).toEqual([]);
  });

  it("does not include the class itself", () => {
    const included = getAllIncludedClasses("A");
    expect(included).not.toContain("A");
  });

  it("has no duplicates", () => {
    const included = getAllIncludedClasses("CE");
    const unique = [...new Set(included)];
    expect(included).toHaveLength(unique.length);
  });
});

describe("getClassesIncluding", () => {
  it("AM is included by B, A1, A2, A, and T", () => {
    const parents = getClassesIncluding("AM");
    expect(parents).toContain("B");
    expect(parents).toContain("A1");
    expect(parents).toContain("A2");
    expect(parents).toContain("A");
    expect(parents).toContain("T");
  });

  it("L is included by B and T", () => {
    const parents = getClassesIncluding("L");
    expect(parents).toContain("B");
    expect(parents).toContain("T");
  });

  it("returns empty for B (nothing directly includes B)", () => {
    expect(getClassesIncluding("B")).toEqual([]);
  });
});

describe("getGrundstoffRequirement", () => {
  it("returns 12 for first acquisition (no existing license)", () => {
    expect(getGrundstoffRequirement(false)).toBe(12);
  });

  it("returns 6 for extension (has existing license)", () => {
    expect(getGrundstoffRequirement(true)).toBe(6);
  });
});
