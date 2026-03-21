import { PrismaClient, AdkStage } from "@prisma/client";

const prisma = new PrismaClient();

export interface AdkTopicSeed {
  stage: AdkStage;
  topic_number: number;
  name_de: string;
  name_en: string;
  description_de?: string;
  description_en?: string;
  is_grundfahraufgabe?: boolean;
  applicable_classes?: string[];
}

export const ADK_CURRICULUM_TOPICS: AdkTopicSeed[] = [
  // ── GRUNDSTUFE ──
  { stage: AdkStage.BASIC, topic_number: 1, name_de: "Fahrzeugkenntnisse", name_en: "Vehicle Familiarity", description_de: "Bedienungseinrichtungen, Sicherheitschecks, Einstellungen" },
  { stage: AdkStage.BASIC, topic_number: 2, name_de: "Sitzposition und Lenkradhaltung", name_en: "Seating Position and Steering", description_de: "Richtige Sitzposition, Spiegeleinstellung, Lenkradhaltung" },
  { stage: AdkStage.BASIC, topic_number: 3, name_de: "Anfahren und Anhalten", name_en: "Starting and Stopping", description_de: "Kontrolliertes Anfahren, Anhalten, Gangwechsel" },
  { stage: AdkStage.BASIC, topic_number: 4, name_de: "Grundlegende Fahrzeugbedienung", name_en: "Basic Vehicle Operation", description_de: "Kupplung, Gas, Bremse, Gangschaltung koordinieren" },
  { stage: AdkStage.BASIC, topic_number: 5, name_de: "Geradeausfahren", name_en: "Driving Straight", description_de: "Spur halten, Geschwindigkeit kontrollieren" },
  { stage: AdkStage.BASIC, topic_number: 6, name_de: "Kurvenfahren", name_en: "Cornering", description_de: "Rechts- und Linkskurven, Geschwindigkeitsanpassung" },
  { stage: AdkStage.BASIC, topic_number: 7, name_de: "Bremsen", name_en: "Braking", description_de: "Normalbremsung, dosiertes Bremsen" },
  { stage: AdkStage.BASIC, topic_number: 8, name_de: "Rückspiegel und Schulterblick", name_en: "Mirror Usage and Shoulder Check", description_de: "Innen-/Außenspiegel, Schulterblick bei Fahrstreifenwechsel" },

  // ── AUFBAUSTUFE ──
  { stage: AdkStage.INTERMEDIATE, topic_number: 1, name_de: "Verhalten an Kreuzungen und Einmündungen", name_en: "Behavior at Intersections", description_de: "Vorfahrt, rechts vor links, ampelgeregelte Kreuzungen" },
  { stage: AdkStage.INTERMEDIATE, topic_number: 2, name_de: "Vorfahrt und Vorrang", name_en: "Right of Way", description_de: "Vorfahrtsregeln, Vorrangzeichen, Kreisverkehr" },
  { stage: AdkStage.INTERMEDIATE, topic_number: 3, name_de: "Verkehrszeichen und Markierungen", name_en: "Traffic Signs and Markings", description_de: "Erkennen und Befolgen von Verkehrszeichen" },
  { stage: AdkStage.INTERMEDIATE, topic_number: 4, name_de: "Geschwindigkeitsanpassung", name_en: "Speed Adjustment", description_de: "Geschwindigkeit an Verkehrslage anpassen" },
  { stage: AdkStage.INTERMEDIATE, topic_number: 5, name_de: "Fahrstreifenwechsel", name_en: "Lane Changing", description_de: "Sicherer Fahrstreifenwechsel mit Spiegelblick und Schulterblick" },
  { stage: AdkStage.INTERMEDIATE, topic_number: 6, name_de: "Abstandhalten", name_en: "Following Distance", description_de: "Sicherheitsabstand, 2-Sekunden-Regel" },

  // ── LEISTUNGSSTUFE ──
  { stage: AdkStage.ADVANCED, topic_number: 1, name_de: "Komplexe Verkehrssituationen", name_en: "Complex Traffic Situations", description_de: "Mehrspurige Kreuzungen, mehrere Verkehrsteilnehmer" },
  { stage: AdkStage.ADVANCED, topic_number: 2, name_de: "Mehrspurige Straßen", name_en: "Multi-lane Roads", description_de: "Ein- und Ausfädeln, Fahrstreifenwahl" },
  { stage: AdkStage.ADVANCED, topic_number: 3, name_de: "Überholen", name_en: "Overtaking", description_de: "Sicheres Überholen, Überholverbote beachten" },
  { stage: AdkStage.ADVANCED, topic_number: 4, name_de: "Defensive Fahrweise", name_en: "Defensive Driving", description_de: "Vorausschauendes Fahren, Gefahrenerkennung" },
  { stage: AdkStage.ADVANCED, topic_number: 5, name_de: "Umweltbewusstes Fahren", name_en: "Eco-Driving", description_de: "Kraftstoffsparendes Fahren, niedrige Drehzahlen" },
  { stage: AdkStage.ADVANCED, topic_number: 6, name_de: "Selbständiges Fahren", name_en: "Independent Driving", description_de: "Eigenständige Streckenführung nach Wegweisern" },

  // ── SONDERFAHRTEN ──
  { stage: AdkStage.SPECIAL_DRIVES, topic_number: 1, name_de: "Autobahnfahrt", name_en: "Highway Driving", description_de: "Auffahren, Fahrstreifenwechsel, Abfahren, Geschwindigkeit" },
  { stage: AdkStage.SPECIAL_DRIVES, topic_number: 2, name_de: "Überlandfahrt", name_en: "Rural Driving", description_de: "Landstraße, Kurvenfahrt, Überholen, Geschwindigkeitsanpassung" },
  { stage: AdkStage.SPECIAL_DRIVES, topic_number: 3, name_de: "Nachtfahrt", name_en: "Night Driving", description_de: "Beleuchtung, eingeschränkte Sicht, Blendung" },

  // ── REIFE-/TESTSTUFE ──
  { stage: AdkStage.EXAM_PREPARATION, topic_number: 1, name_de: "Prüfungsstrecke simulieren", name_en: "Exam Route Simulation", description_de: "Prüfungstypische Strecken und Aufgaben üben" },
  { stage: AdkStage.EXAM_PREPARATION, topic_number: 2, name_de: "Eigenständiges Navigieren", name_en: "Independent Navigation", description_de: "Selbständiges Fahren nach Anweisung oder Beschilderung" },
  { stage: AdkStage.EXAM_PREPARATION, topic_number: 3, name_de: "Stressbewältigung", name_en: "Stress Management", description_de: "Umgang mit Prüfungsstress und unerwarteten Situationen" },
  { stage: AdkStage.EXAM_PREPARATION, topic_number: 4, name_de: "Prüfungsreife", name_en: "Exam Readiness", description_de: "Gesamtbewertung der Prüfungsbereitschaft" },

  // ── GRUNDFAHRAUFGABEN ──
  { stage: AdkStage.BASIC_DRIVING_TASKS, topic_number: 1, name_de: "Einparken längs (am Fahrbahnrand)", name_en: "Parallel Parking", description_de: "Rückwärts einparken am Fahrbahnrand", is_grundfahraufgabe: true },
  { stage: AdkStage.BASIC_DRIVING_TASKS, topic_number: 2, name_de: "Einparken quer/schräg (Parkplatz)", name_en: "Perpendicular/Angled Parking", description_de: "Rückwärts einparken in Queraufstellung", is_grundfahraufgabe: true },
  { stage: AdkStage.BASIC_DRIVING_TASKS, topic_number: 3, name_de: "Rückwärtsfahren mit Richtungsänderung", name_en: "Reversing with Direction Change", description_de: "Rückwärtsfahren um eine Ecke", is_grundfahraufgabe: true },
  { stage: AdkStage.BASIC_DRIVING_TASKS, topic_number: 4, name_de: "Umkehren", name_en: "U-Turn / Three-Point Turn", description_de: "Wenden in einer engen Straße", is_grundfahraufgabe: true },
  { stage: AdkStage.BASIC_DRIVING_TASKS, topic_number: 5, name_de: "Gefahrbremsung", name_en: "Emergency Braking", description_de: "Vollbremsung aus mindestens 30 km/h", is_grundfahraufgabe: true },
];

/**
 * Seeds the official ADK curriculum topics per FahrschAusbO §5.
 * Idempotent: upserts by stage + topic_number + is_official.
 */
export async function seedAdkCurriculum(): Promise<void> {
  let created = 0;
  let updated = 0;

  for (const topic of ADK_CURRICULUM_TOPICS) {
    const existing = await prisma.adkCurriculumTopic.findFirst({
      where: {
        stage: topic.stage,
        topic_number: topic.topic_number,
        is_official: true,
        deleted_at: null,
      },
    });

    if (existing) {
      await prisma.adkCurriculumTopic.update({
        where: { id: existing.id },
        data: {
          name_de: topic.name_de,
          name_en: topic.name_en,
          description_de: topic.description_de ?? null,
          is_grundfahraufgabe: topic.is_grundfahraufgabe ?? false,
          applicable_classes: topic.applicable_classes ?? [],
          deleted_at: null,
        },
      });
      updated++;
    } else {
      await prisma.adkCurriculumTopic.create({
        data: {
          stage: topic.stage,
          topic_number: topic.topic_number,
          name_de: topic.name_de,
          name_en: topic.name_en,
          description_de: topic.description_de ?? null,
          is_official: true,
          is_grundfahraufgabe: topic.is_grundfahraufgabe ?? false,
          applicable_classes: topic.applicable_classes ?? [],
        },
      });
      created++;
    }
  }

  console.log(`  ADK curriculum: ${created} created, ${updated} updated (${ADK_CURRICULUM_TOPICS.length} total topics)`);
}
