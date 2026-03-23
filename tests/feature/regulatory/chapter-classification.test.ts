/**
 * Feature tests for chapter classification logic.
 * Validates that chapter names are correctly classified as
 * GRUNDSTOFF or ZUSATZSTOFF per FahrschAusbO.
 */

import {
  GRUNDSTOFF_TOPICS,
  classifyChapter,
  isGrundstoff,
  getTopicNumber,
} from "../../../src/utils/regulatory-helpers";

import { ChapterType } from "@prisma/client";

describe("Chapter Classification (FahrschAusbO)", () => {
  describe("all 12 Grundstoff topics are correctly classified", () => {
    const expectedTopics = [
      { name: "Persönliche Voraussetzungen", number: 1 },
      { name: "Risikofaktoren", number: 2 },
      { name: "Verkehrsrecht", number: 3 },
      { name: "Verkehrszeichen", number: 4 },
      { name: "Vorfahrtsregeln", number: 5 },
      { name: "Geschwindigkeit und Abstand", number: 6 },
      { name: "Andere Verkehrsteilnehmer", number: 7 },
      { name: "Fahrtechniken", number: 8 },
      { name: "Fahrzeugtechnik", number: 9 },
      { name: "Umweltbewusstes Fahren", number: 10 },
      { name: "Unfallverhalten", number: 11 },
      { name: "Besondere Situationen", number: 12 },
    ];

    it.each(expectedTopics)(
      "topic $number: '$name' → GRUNDSTOFF",
      ({ name, number }) => {
        const result = classifyChapter(name);
        expect(result.type).toBe(ChapterType.GRUNDSTOFF);
        expect(result.topicNumber).toBe(number);
      }
    );
  });

  describe("Zusatzstoff topics for common classes", () => {
    const zusatzstoffTopics = [
      "Technische Bedingungen",
      "Fahren mit Solokraftfahrzeugen und Zügen",
      "Wirkung von Kräften beim Fahren",
      "Besonderes Verhalten beim Motorradfahren",
      "Besondere Gefahren beim Motorradfahren",
      "Fahrbahn und Witterungsverhältnisse",
      "Besonderheiten der Fahrdynamik",
    ];

    it.each(zusatzstoffTopics)(
      "'%s' → ZUSATZSTOFF with null topic number",
      (name) => {
        const result = classifyChapter(name);
        expect(result.type).toBe(ChapterType.ZUSATZSTOFF);
        expect(result.topicNumber).toBeNull();
      }
    );
  });

  describe("edge cases", () => {
    it("empty string is classified as ZUSATZSTOFF", () => {
      const result = classifyChapter("");
      expect(result.type).toBe(ChapterType.ZUSATZSTOFF);
      expect(result.topicNumber).toBeNull();
    });

    it("partial Grundstoff name match does not classify as GRUNDSTOFF", () => {
      // "Verkehr" is not a valid Grundstoff topic, only "Verkehrsrecht" and "Verkehrszeichen" are
      expect(isGrundstoff("Verkehr")).toBe(false);
      expect(isGrundstoff("Vorfahrt")).toBe(false);
    });

    it("names with extra whitespace are not matched", () => {
      expect(isGrundstoff(" Verkehrsrecht")).toBe(false);
      expect(isGrundstoff("Verkehrsrecht ")).toBe(false);
    });
  });

  describe("Grundstoff topic consistency", () => {
    it("GRUNDSTOFF_TOPICS constant matches the official FahrschAusbO Anlage 1 order", () => {
      // Topic 1 must be personal prerequisites
      expect(GRUNDSTOFF_TOPICS[0].name).toBe("Persönliche Voraussetzungen");
      // Topic 6 must be speed and distance
      expect(GRUNDSTOFF_TOPICS[5].name).toBe("Geschwindigkeit und Abstand");
      // Topic 12 must be special situations
      expect(GRUNDSTOFF_TOPICS[11].name).toBe("Besondere Situationen");
    });

    it("every Grundstoff topic has a unique topic number", () => {
      const numbers = GRUNDSTOFF_TOPICS.map(t => t.topicNumber);
      expect(new Set(numbers).size).toBe(GRUNDSTOFF_TOPICS.length);
    });

    it("topic numbers are sequential starting from 1", () => {
      GRUNDSTOFF_TOPICS.forEach((topic, index) => {
        expect(topic.topicNumber).toBe(index + 1);
      });
    });
  });
});
