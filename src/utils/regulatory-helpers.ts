/**
 * Regulatory Helpers
 * Utility functions for German driving school regulatory logic.
 * Based on FeV (Fahrerlaubnisverordnung) and FahrschAusbO.
 */

import { ChapterType } from "@prisma/client";

/**
 * The 12 standard Grundstoff topic names per FahrschAusbO Anlage 1.
 * Topic numbers 1-12 follow the official curriculum order.
 */
export const GRUNDSTOFF_TOPICS = [
  { name: "Persönliche Voraussetzungen", topicNumber: 1 },
  { name: "Risikofaktoren", topicNumber: 2 },
  { name: "Verkehrsrecht", topicNumber: 3 },
  { name: "Verkehrszeichen", topicNumber: 4 },
  { name: "Vorfahrtsregeln", topicNumber: 5 },
  { name: "Geschwindigkeit und Abstand", topicNumber: 6 },
  { name: "Andere Verkehrsteilnehmer", topicNumber: 7 },
  { name: "Fahrtechniken", topicNumber: 8 },
  { name: "Fahrzeugtechnik", topicNumber: 9 },
  { name: "Umweltbewusstes Fahren", topicNumber: 10 },
  { name: "Unfallverhalten", topicNumber: 11 },
  { name: "Besondere Situationen", topicNumber: 12 },
] as const;

/** Set of Grundstoff topic names for fast lookup */
export const GRUNDSTOFF_NAMES: Set<string> = new Set(GRUNDSTOFF_TOPICS.map(t => t.name));

/**
 * Number of Grundstoff lessons required for first acquisition vs. extension.
 * Per FahrschAusbO §4.
 */
export const GRUNDSTOFF_HOURS = {
  FIRST_ACQUISITION: 12, // Ersterwerb
  EXTENSION: 6, // Erweiterung (already holds another class)
} as const;

/**
 * Maximum theory lessons per day.
 * Per FahrschAusbO: max 2 Doppelstunden (90 min each) per day.
 */
export const MAX_THEORY_LESSONS_PER_DAY = 2;

/**
 * Standard lesson durations in minutes.
 */
export const LESSON_DURATION = {
  THEORY_DOPPELSTUNDE: 90,
  PRACTICAL_UNIT: 45,
} as const;

/**
 * Class inclusions per §6 Abs. 3 FeV.
 * Key = parent class, Value = array of included class names.
 */
export const CLASS_INCLUSIONS: Record<string, string[]> = {
  B: ["AM", "L"],
  A1: ["AM"],
  A2: ["A1", "AM"],
  A: ["A2", "A1", "AM"],
  C: ["C1"],
  CE: ["C1E", "BE", "T"],
  D: ["D1"],
  DE: ["D1E", "BE"],
  T: ["AM", "L"],
};

/**
 * Determines if a chapter name is a Grundstoff topic.
 */
export function isGrundstoff(chapterName: string): boolean {
  return GRUNDSTOFF_NAMES.has(chapterName);
}

/**
 * Gets the topic number for a Grundstoff chapter (1-12), or null if Zusatzstoff.
 */
export function getTopicNumber(chapterName: string): number | null {
  const topic = GRUNDSTOFF_TOPICS.find(t => t.name === chapterName);
  return topic?.topicNumber ?? null;
}

/**
 * Classifies a chapter name as GRUNDSTOFF or ZUSATZSTOFF.
 */
export function classifyChapter(chapterName: string): {
  type: ChapterType;
  topicNumber: number | null;
} {
  const topicNumber = getTopicNumber(chapterName);
  return {
    type: topicNumber !== null ? ChapterType.GRUNDSTOFF : ChapterType.ZUSATZSTOFF,
    topicNumber,
  };
}

/**
 * Gets all classes directly included by a given class per §6 FeV.
 * Does NOT resolve transitive inclusions.
 */
export function getDirectIncludedClasses(className: string): string[] {
  return CLASS_INCLUSIONS[className] ?? [];
}

/**
 * Gets all classes included by a given class, including transitive inclusions.
 * Example: A → [A2, A1, AM] (A includes A2, which includes A1, which includes AM)
 */
export function getAllIncludedClasses(className: string): string[] {
  const result = new Set<string>();
  const queue = [...getDirectIncludedClasses(className)];

  while (queue.length > 0) {
    const current = queue.pop()!;
    if (!result.has(current)) {
      result.add(current);
      queue.push(...getDirectIncludedClasses(current));
    }
  }

  return Array.from(result);
}

/**
 * Gets all classes that include the given class (reverse lookup).
 * Example: "AM" → ["B", "A1", "A2", "A", "T"]
 */
export function getClassesIncluding(className: string): string[] {
  const result: string[] = [];
  for (const [parent, included] of Object.entries(CLASS_INCLUSIONS)) {
    if (included.includes(className)) {
      result.push(parent);
    }
  }
  return result;
}

/**
 * Determines the Grundstoff requirement based on whether the student
 * already holds another driving license (Erweiterung).
 *
 * @param hasExistingLicense - Whether the student already holds any driving license
 * @returns Number of Grundstoff Doppelstunden required
 */
export function getGrundstoffRequirement(hasExistingLicense: boolean): number {
  return hasExistingLicense ? GRUNDSTOFF_HOURS.EXTENSION : GRUNDSTOFF_HOURS.FIRST_ACQUISITION;
}

/**
 * Classes that are always extensions (Erweiterung) because they require B as prerequisite.
 * Their Grundstoff is always 6 (not 12).
 */
export const ALWAYS_EXTENSION_CLASSES = new Set([
  "BE",
  "B96",
  "C",
  "C1",
  "CE",
  "C1E",
  "D",
  "D1",
  "DE",
  "D1E",
]);

/**
 * Classes that are Schlüsselzahlen (key numbers) — not full separate classes.
 * They have special training requirements.
 */
export const SCHLUESSELZAHL_CLASSES = new Set(["B96", "B196", "B197"]);

/**
 * B197 Schaltkompetenz (manual transmission competency) requirements.
 * Per Anlage 7 Nr. 13 FeV:
 * - 10 × 45-min Schaltstunden (manual transmission lessons)
 * - 1 × 15-min Schaltkompetenzprüfung (competency test with instructor)
 * - Competency test can only be taken AFTER all Schaltstunden are completed
 */
export const B197_REQUIREMENTS = {
  MANUAL_TRANSMISSION_HOURS: 10,
  MANUAL_COMPETENCY_TESTS: 1,
} as const;

/**
 * D-class theory hours depend on prerequisite held by the student.
 * Per FahrschAusbO Anlage 2.1:
 * - From B: full Zusatzstoff
 * - From C/C1: reduced Zusatzstoff (overlapping content already covered)
 * Grundstoff is always 6 for D-classes (always extension).
 */
export const D_CLASS_THEORY_BY_PREREQUISITE: Record<
  string,
  Record<string, { grundstoff: number; zusatzstoff: number }>
> = {
  D: {
    B: { grundstoff: 6, zusatzstoff: 18 },
    C: { grundstoff: 6, zusatzstoff: 12 },
    C1: { grundstoff: 6, zusatzstoff: 14 },
  },
  D1: {
    B: { grundstoff: 6, zusatzstoff: 10 },
    C: { grundstoff: 6, zusatzstoff: 4 },
    C1: { grundstoff: 6, zusatzstoff: 6 },
  },
};

/**
 * D-class special drive hours also depend on prerequisite.
 * Per FahrschAusbO Anlage 4.
 */
export const D_CLASS_DRIVES_BY_PREREQUISITE: Record<
  string,
  Record<string, { rural: number; highway: number; night: number }>
> = {
  D: {
    B: { rural: 8, highway: 4, night: 4 },
    C: { rural: 4, highway: 2, night: 2 },
    C1: { rural: 6, highway: 2, night: 2 },
  },
  D1: {
    B: { rural: 4, highway: 2, night: 2 },
    C: { rural: 2, highway: 1, night: 1 },
    C1: { rural: 2, highway: 1, night: 1 },
  },
};

/**
 * Theory hours split per class (Grundstoff + Zusatzstoff).
 * Used for validating seed data and calculating requirements.
 */
export const THEORY_HOUR_SPLITS: Record<string, { grundstoff: number; zusatzstoff: number }> = {
  B: { grundstoff: 12, zusatzstoff: 2 },
  BF17: { grundstoff: 12, zusatzstoff: 2 },
  BA: { grundstoff: 12, zusatzstoff: 2 },
  B197: { grundstoff: 12, zusatzstoff: 2 },
  B96: { grundstoff: 0, zusatzstoff: 2.5 },
  BE: { grundstoff: 0, zusatzstoff: 0 },
  B196: { grundstoff: 0, zusatzstoff: 4 },
  A: { grundstoff: 12, zusatzstoff: 4 },
  A1: { grundstoff: 12, zusatzstoff: 4 },
  A2: { grundstoff: 12, zusatzstoff: 4 },
  AM: { grundstoff: 12, zusatzstoff: 2 },
  MO: { grundstoff: 6, zusatzstoff: 0 },
  C: { grundstoff: 6, zusatzstoff: 10 },
  C1: { grundstoff: 6, zusatzstoff: 6 },
  CE: { grundstoff: 0, zusatzstoff: 4 },
  C1E: { grundstoff: 0, zusatzstoff: 4 },
  D: { grundstoff: 6, zusatzstoff: 18 },
  D1: { grundstoff: 6, zusatzstoff: 10 },
  DE: { grundstoff: 0, zusatzstoff: 4 },
  D1E: { grundstoff: 0, zusatzstoff: 4 },
  L: { grundstoff: 12, zusatzstoff: 2 },
  T: { grundstoff: 12, zusatzstoff: 6 },
};

/**
 * Special drive requirements per class per FahrschAusbO Anlage 4.
 * Units are 45-minute driving lessons.
 */
export const SPECIAL_DRIVE_REQUIREMENTS: Record<
  string,
  { rural: number; highway: number; night: number }
> = {
  B: { rural: 5, highway: 4, night: 3 },
  BF17: { rural: 5, highway: 4, night: 3 },
  BA: { rural: 5, highway: 4, night: 3 },
  B197: { rural: 5, highway: 4, night: 3 },
  BE: { rural: 3, highway: 1, night: 1 },
  A: { rural: 5, highway: 4, night: 3 },
  A1: { rural: 5, highway: 4, night: 3 },
  A2: { rural: 5, highway: 4, night: 3 },
  C: { rural: 5, highway: 2, night: 3 },
  C1: { rural: 3, highway: 1, night: 1 },
  CE: { rural: 5, highway: 2, night: 3 },
  C1E: { rural: 3, highway: 1, night: 1 },
  D: { rural: 8, highway: 4, night: 4 },
  D1: { rural: 4, highway: 2, night: 2 },
  DE: { rural: 4, highway: 2, night: 2 },
  D1E: { rural: 3, highway: 1, night: 1 },
};
