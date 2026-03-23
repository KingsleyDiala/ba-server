import { PrismaClient, ChapterType } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * The 12 standard Grundstoff (basic theory) topics per FahrschAusbO Anlage 1.
 * These are universal across ALL driving license classes.
 * Topic numbers 1-12 follow the official curriculum order.
 */
const GRUNDSTOFF_TOPICS: { name: string; description: string; topic_number: number }[] = [
  { name: "Persönliche Voraussetzungen", description: "Fitness, Alkohol, Drogen", topic_number: 1 },
  { name: "Risikofaktoren", description: "Ablenkung, Müdigkeit, Risikobewertung", topic_number: 2 },
  { name: "Verkehrsrecht", description: "Gesetze, Haftung, Versicherung", topic_number: 3 },
  { name: "Verkehrszeichen", description: "Warn-, Vorschrift-, Hinweiszeichen", topic_number: 4 },
  { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen", topic_number: 5 },
  { name: "Geschwindigkeit und Abstand", description: "Tempolimits, Sicherheitsabstand", topic_number: 6 },
  { name: "Andere Verkehrsteilnehmer", description: "Fußgänger, Radfahrer, Einsatzfahrzeuge", topic_number: 7 },
  { name: "Fahrtechniken", description: "Überholen, Abbiegen, Spurwechsel", topic_number: 8 },
  { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter", topic_number: 9 },
  { name: "Umweltbewusstes Fahren", description: "Kraftstoffeffizienz, Emissionen", topic_number: 10 },
  { name: "Unfallverhalten", description: "Erste Hilfe, Unfallsicherung", topic_number: 11 },
  { name: "Besondere Situationen", description: "Nacht, Regen, Autobahn", topic_number: 12 },
];

/** Exported for use in tests and data migration */
export { GRUNDSTOFF_TOPICS };

/** Helper to build chapter array with type annotations */
function buildChapters(
  zusatzstoffChapters: { name: string; description: string }[],
  includeGrundstoff = true
): { name: string; description: string; type: ChapterType; topic_number: number | null }[] {
  const chapters: { name: string; description: string; type: ChapterType; topic_number: number | null }[] = [];

  if (includeGrundstoff) {
    for (const topic of GRUNDSTOFF_TOPICS) {
      chapters.push({
        name: topic.name,
        description: topic.description,
        type: ChapterType.GRUNDSTOFF,
        topic_number: topic.topic_number,
      });
    }
  }

  for (const chapter of zusatzstoffChapters) {
    chapters.push({
      name: chapter.name,
      description: chapter.description,
      type: ChapterType.ZUSATZSTOFF,
      topic_number: null,
    });
  }

  return chapters;
}

async function seedClasses() {
  const classes = [
    {
      name: "A",
      description: "Motorradführerschein für unbegrenzte Leistung",
      category: "Motorrad",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 16, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
        { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // Class A-Specific Zusatzstoff (4)
        { name: "Motorradbedienung", description: "Lenken, Bremsen, Schalten" },
        { name: "Sicherheitsausrüstung", description: "Helm, Schutzkleidung" },
        { name: "Kurvenfahrtechnik", description: "Neigung, Geschwindigkeit" },
        { name: "Motorradwartung", description: "Kette, Bremsen, Öl" },
      ]),
    },
    {
      name: "A1",
      description: "Motorradführerschein bis 125 cm³",
      category: "Motorrad",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 16, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
        { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // Class A1-Specific Zusatzstoff (4)
        { name: "Leichtmotorradbedienung", description: "Lenken, Bremsen für A1" },
        { name: "Sicherheitsausrüstung", description: "Helm, Schutzkleidung" },
        { name: "Kurvenfahrtechnik A1", description: "Neigung für Leichtmotorräder" },
        { name: "Leichtmotorradwartung", description: "Pflege von 125 cm³ Bikes" },
      ]),
    },
    {
      name: "A2",
      description: "Motorradführerschein bis 35 kW",
      category: "Motorrad",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 16, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
        { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // Class A2-Specific Zusatzstoff (4)
        { name: "Motorradbedienung A2", description: "Lenken, Bremsen für 35 kW" },
        { name: "Sicherheitsausrüstung", description: "Helm, Schutzkleidung" },
        { name: "Kurvenfahrtechnik A2", description: "Neigung für mittlere Motorräder" },
        { name: "Motorradwartung A2", description: "Pflege von A2-Bikes" },
      ]),
    },
    {
      name: "ADR",
      description: "Gefahrgutschulung",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 18, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Grundlagen Gefahrgut", description: "Gesetzliche Vorschriften, Klassifizierung" },
        { name: "Verpackungsvorschriften", description: "Kennzeichnung, Verpackung" },
        { name: "Transportvorschriften", description: "Lade- und Entladeverfahren" },
        { name: "Sicherheitsausrüstung", description: "Schutzkleidung, Notfallausrüstung" },
        { name: "Unfallmaßnahmen", description: "Verhalten bei Gefahrgutunfällen" },
      ], false),
    },
    {
      name: "AM",
      description: "Rollerschein bis 45 km/h",
      category: "Motorrad",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 14, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // AM-Specific Zusatzstoff (2)
        { name: "Rollerbedienung", description: "Lenken, Bremsen für Roller" },
        { name: "Sicherheitsausrüstung AM", description: "Helm, Schutzkleidung" },
      ]),
    },
    {
      name: "ASF",
      description: "Aufbauseminar für Fahranfänger",
      category: "Seminar",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 8, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Einführung ASF", description: "Ziele des Seminars" },
        { name: "Verkehrspsychologie", description: "Fahrverhalten, Risiken" },
        { name: "Verkehrssicherheit", description: "Defensives Fahren" },
        { name: "Gruppenarbeit", description: "Diskussion, Fallstudien" },
      ], false),
    },
    {
      name: "B",
      description: "PKW-Führerschein",
      category: "PKW",
      is_active: true,
      training_details: [
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 3, mins_per_hour: 0 },
        { type: "THEORY", mandatory_hours: 12, mins_per_hour: 0 },
        { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 0 },
        { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 0 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 2, mins_per_hour: 0 },
      ],
      chapters: buildChapters([
        // Class B-Specific Zusatzstoff (2)
        { name: "Fahrzeugbedienung", description: "Lenken, Bremsen, Schalten" },
        { name: "Sicherheitssysteme", description: "ABS, Airbags, Sicherheitsgurte" },
      ]),
    },
    {
      name: "B196",
      description: "Erweiterung für Leichtmotorräder",
      category: "Motorrad",
      is_active: true,
      training_details: [
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 3, mins_per_hour: 90 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 2, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 3, mins_per_hour: 90 },
        { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90 },
      ],
      chapters: buildChapters([
        // B196-Specific Zusatzstoff (4)
        { name: "Leichtmotorradbedienung", description: "Lenken, Bremsen für B196" },
        { name: "Sicherheitsausrüstung", description: "Helm, Schutzkleidung" },
        { name: "Fahrtechniken B196", description: "Kurven, Geschwindigkeit" },
        { name: "Verkehrsregeln Motorrad", description: "Spezifische Vorschriften" },
      ]),
    },
    {
      name: "B197",
      description: "PKW mit Schalt- und Automatikgetriebe",
      category: "PKW",
      is_active: true,
      training_details: [
        { type: "MANUAL_TRANSMISSION", mandatory_hours: 10, mins_per_hour: 0 },
        { type: "THEORY", mandatory_hours: 14, mins_per_hour: 0 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 0 },
        { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 0 },
        { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 0 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 0 },
      ],
      chapters: buildChapters([
        // B197-Specific Zusatzstoff (2)
        { name: "Fahrzeugbedienung", description: "Lenken, Bremsen, Schalten" },
        { name: "Sicherheitssysteme", description: "ABS, Airbags, Sicherheitsgurte" },
      ]),
    },
    {
      name: "B96",
      description: "PKW mit Anhänger bis 4.250 kg",
      category: "PKW",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 7, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 3, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // B96-Specific Zusatzstoff (4)
        { name: "Anhängerregelungen", description: "Zulässige Massen, Vorschriften" },
        { name: "Ladungssicherung", description: "Sicherung von Anhängern" },
        { name: "Fahrtechniken Anhänger", description: "Rückwärtsfahren, Kurven" },
        { name: "Fahrzeugtechnik Anhänger", description: "Kupplung, Bremsen" },
      ]),
    },
    {
      name: "BA",
      description: "PKW mit Automatikgetriebe",
      category: "PKW",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 14, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
        { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // BA-Specific Zusatzstoff (2)
        { name: "Automatikbedienung", description: "Automatikgetriebe, Bremsen" },
        { name: "Sicherheitssysteme", description: "ABS, Airbags, Sicherheitsgurte" },
      ]),
    },
    {
      name: "BE",
      description: "PKW mit Anhänger bis 7.000 kg",
      category: "PKW",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 3, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 2, mins_per_hour: 45 },
        { type: "SPECIAL_NIGHT", mandatory_hours: 1, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // BE-Specific Zusatzstoff (5)
        { name: "Anhängerregelungen BE", description: "Zulässige Massen, Vorschriften" },
        { name: "Ladungssicherung BE", description: "Sicherung schwerer Anhänger" },
        { name: "Fahrtechniken BE", description: "Rückwärtsfahren, Kurven" },
        { name: "Fahrzeugtechnik BE", description: "Kupplung, Bremsen" },
        { name: "Sicherheitsvorschriften", description: "Anhängersicherheit" },
      ]),
    },
    {
      name: "BF17",
      description: "Begleitetes Fahren ab 17",
      category: "PKW",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 14, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
        { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // BF17-Specific Zusatzstoff (2)
        { name: "Fahrzeugbedienung", description: "Lenken, Bremsen, Schalten" },
        { name: "Begleitetes Fahren", description: "Regeln für BF17" },
      ]),
    },
    {
      name: "BOTE",
      description: "Bootstheorie",
      category: "Seminar",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Schifffahrtsrecht", description: "Regeln auf Binnengewässern" },
        { name: "Navigation", description: "Kartenlesen, Orientierung" },
        { name: "Sicherheitsausrüstung", description: "Rettungswesten, Notfallausrüstung" },
        { name: "Wetterkunde", description: "Wetterbedingungen auf dem Wasser" },
      ], false),
    },
    {
      name: "BSP",
      description: "Bootsschein Binnen",
      category: "Boot",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Schifffahrtsrecht Binnen", description: "Regeln für Binnengewässer" },
        { name: "Navigation Binnen", description: "Karten, Orientierung" },
        { name: "Sicherheitsausrüstung", description: "Rettungswesten, Ausrüstung" },
        { name: "Manövrieren", description: "Anlegen, Wenden" },
      ], false),
    },
    {
      name: "C",
      description: "LKW-Führerschein",
      category: "LKW",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 20, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
        { type: "SPECIAL_NIGHT", mandatory_hours: 2, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // Class C-Specific Zusatzstoff (10)
        { name: "LKW-Bedienung", description: "Lenken, Bremsen, Schalten" },
        { name: "Ladungssicherung", description: "Sicherung schwerer Ladung" },
        { name: "Fahrphysik LKW", description: "Gewicht, Schwerpunkt" },
        { name: "LKW-Wartung", description: "Technische Inspektion" },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz, Vorschriften" },
        { name: "Fahrstreckenplanung", description: "Routen, Pausen" },
        { name: "Gefahrgutgrundlagen", description: "Einführung Gefahrgut" },
        { name: "LKW-Manöver", description: "Rückwärtsfahren, Anlegen" },
        { name: "Wirtschaftliches Fahren", description: "Kraftstoffeinsparung" },
        { name: "Berufskraftfahrer", description: "Rechte und Pflichten" },
      ]),
    },
    {
      name: "C1",
      description: "LKW bis 7,5 t",
      category: "LKW",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 16, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 3, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 2, mins_per_hour: 45 },
        { type: "SPECIAL_NIGHT", mandatory_hours: 1, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // C1-Specific Zusatzstoff (6)
        { name: "LKW-Bedienung C1", description: "Lenken, Bremsen für 7,5 t" },
        { name: "Ladungssicherung C1", description: "Sicherung mittlerer Ladung" },
        { name: "Fahrphysik C1", description: "Gewicht, Schwerpunkt" },
        { name: "LKW-Wartung C1", description: "Technische Inspektion" },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz" },
        { name: "Fahrstreckenplanung", description: "Routen, Pausen" },
      ]),
    },
    {
      name: "C1E",
      description: "LKW bis 7,5 t mit Anhänger",
      category: "LKW",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 3, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 2, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // C1E-Specific Zusatzstoff (4)
        { name: "Anhängerbedienung C1E", description: "Kuppeln, Bremsen" },
        { name: "Ladungssicherung C1E", description: "Sicherung Anhängerladung" },
        { name: "Fahrtechniken C1E", description: "Rückwärtsfahren, Kurven" },
        { name: "Sicherheitsvorschriften", description: "Anhängersicherheit" },
      ]),
    },
    {
      name: "CE",
      description: "LKW mit Anhänger",
      category: "LKW",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 16, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // CE-Specific Zusatzstoff (6)
        { name: "Anhängerbedienung CE", description: "Kuppeln, Bremsen" },
        { name: "Ladungssicherung CE", description: "Sicherung schwerer Ladung" },
        { name: "Fahrtechniken CE", description: "Rückwärtsfahren, Kurven" },
        { name: "Fahrzeugtechnik CE", description: "Anhängerwartung" },
        { name: "Sicherheitsvorschriften", description: "Berufskraftfahrerpflichten" },
        { name: "Fahrstreckenplanung", description: "Routen, Pausen" },
      ]),
    },
    {
      name: "D",
      description: "Bus-Führerschein",
      category: "Bus",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 20, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 6, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
        { type: "SPECIAL_NIGHT", mandatory_hours: 2, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // D-Specific Zusatzstoff (10)
        { name: "Busbedienung", description: "Lenken, Bremsen, Türen" },
        { name: "Passagiersicherheit", description: "Sicherheitsgurte, Notausgänge" },
        { name: "Fahrphysik Bus", description: "Gewicht, Schwerpunkt" },
        { name: "Buswartung", description: "Technische Inspektion" },
        { name: "Fahrgastvorschriften", description: "Verhalten, Kommunikation" },
        { name: "Fahrstreckenplanung", description: "Routen, Fahrpläne" },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz, Vorschriften" },
        { name: "Busmanöver", description: "Rückwärtsfahren, Anlegen" },
        { name: "Wirtschaftliches Fahren", description: "Kraftstoffeinsparung" },
        { name: "Berufskraftfahrer", description: "Rechte und Pflichten" },
      ]),
    },
    {
      name: "D-A1/A3",
      description: "Drohnenschein A1/A3",
      category: "Drohne",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Luftfahrtrecht", description: "Drohnenvorschriften" },
        { name: "Sicherheitsregeln", description: "Flugsicherheit" },
        { name: "Drohnenbedienung", description: "Steuerung, Funktionen" },
      ], false),
    },
    {
      name: "D-A2",
      description: "Drohnenschein A2",
      category: "Drohne",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 6, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Luftfahrtrecht A2", description: "Erweiterte Vorschriften" },
        { name: "Sicherheitsregeln A2", description: "Flugsicherheit" },
        { name: "Drohnenbedienung A2", description: "Steuerung, Funktionen" },
        { name: "Flugplanung", description: "Routen, Einschränkungen" },
      ], false),
    },
    {
      name: "D1",
      description: "Kleinbus bis 16 Plätze",
      category: "Bus",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 16, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 4, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 3, mins_per_hour: 45 },
        { type: "SPECIAL_NIGHT", mandatory_hours: 1, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // D1-Specific Zusatzstoff (6)
        { name: "Kleinbusbedienung", description: "Lenken, Bremsen" },
        { name: "Passagiersicherheit D1", description: "Sicherheitsgurte" },
        { name: "Fahrphysik D1", description: "Gewicht, Schwerpunkt" },
        { name: "Kleinbuswartung", description: "Technische Inspektion" },
        { name: "Fahrgastvorschriften", description: "Verhalten, Kommunikation" },
        { name: "Fahrstreckenplanung", description: "Routen, Fahrpläne" },
      ]),
    },
    {
      name: "D1E",
      description: "Kleinbus mit Anhänger",
      category: "Bus",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 3, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 2, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // D1E-Specific Zusatzstoff (4)
        { name: "Anhängerbedienung D1E", description: "Kuppeln, Bremsen" },
        { name: "Ladungssicherung D1E", description: "Sicherung Anhängerladung" },
        { name: "Fahrtechniken D1E", description: "Rückwärtsfahren, Kurven" },
        { name: "Sicherheitsvorschriften", description: "Anhängersicherheit" },
      ]),
    },
    {
      name: "DE",
      description: "Bus mit Anhänger",
      category: "Bus",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 16, mins_per_hour: 90 },
        { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
        { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // DE-Specific Zusatzstoff (6)
        { name: "Anhängerbedienung DE", description: "Kuppeln, Bremsen" },
        { name: "Ladungssicherung DE", description: "Sicherung schwerer Ladung" },
        { name: "Fahrtechniken DE", description: "Rückwärtsfahren, Kurven" },
        { name: "Fahrzeugtechnik DE", description: "Anhängerwartung" },
        { name: "Sicherheitsvorschriften", description: "Berufskraftfahrerpflichten" },
        { name: "Fahrstreckenplanung", description: "Routen, Pausen" },
      ]),
    },
    {
      name: "ECO",
      description: "Ökologisches Fahren",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Kraftstoffeffizienz", description: "Fahrtechniken zur Einsparung" },
        { name: "Fahrzeugwartung", description: "Technik für Ökofahren" },
        { name: "Verkehrsplanung", description: "Routenoptimierung" },
        { name: "Umweltvorschriften", description: "Emissionsregeln" },
      ], false),
    },
    {
      name: "EH",
      description: "Erste-Hilfe-Kurs",
      category: "Seminar",
      is_active: true,
      training_details: [{ type: "THEORY", mandatory_hours: 8, mins_per_hour: 90 }],
      chapters: buildChapters([
        { name: "Grundlagen Erste Hilfe", description: "Lebensrettende Maßnahmen" },
        { name: "Wundversorgung", description: "Verbände, Blutstillung" },
        { name: "Notruf", description: "Verhalten bei Notfällen" },
        { name: "Reanimation", description: "Herz-Lungen-Wiederbelebung" },
      ], false),
    },
    {
      name: "ERDB.",
      description: "Erdbaumaschinen",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 4, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Maschinenbedienung", description: "Grundlagen Bagger, Radlader" },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz" },
        { name: "Wartung", description: "Technische Inspektion" },
        { name: "Baustellenregeln", description: "Verhalten auf Baustellen" },
      ], false),
    },
    {
      name: "FES",
      description: "Fahreignungsseminar",
      category: "Seminar",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 8, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Einführung FES", description: "Ziele des Seminars" },
        { name: "Verkehrspsychologie", description: "Fahrverhalten, Risiken" },
        { name: "Verkehrssicherheit", description: "Defensives Fahren" },
        { name: "Gruppenarbeit", description: "Diskussion, Fallstudien" },
      ], false),
    },
    {
      name: "GQC",
      description: "Grundqualifikation LKW",
      category: "LKW",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 35, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 5, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Verkehrsrecht LKW", description: "Berufskraftfahrerrecht" },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz" },
        { name: "Ladungssicherung", description: "Techniken und Vorschriften" },
        { name: "Fahrphysik", description: "Gewicht, Schwerpunkt" },
        { name: "Wirtschaftliches Fahren", description: "Kraftstoffeinsparung" },
        { name: "Fahrstreckenplanung", description: "Routen, Pausen" },
        { name: "Fahrzeugtechnik", description: "Wartung, Inspektion" },
      ], false),
    },
    {
      name: "GWD",
      description: "Grundqualifikation Bus",
      category: "Bus",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 35, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 5, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Verkehrsrecht Bus", description: "Berufskraftfahrerrecht" },
        { name: "Passagiersicherheit", description: "Sicherheitsvorkehrungen" },
        { name: "Fahrgastvorschriften", description: "Kommunikation, Verhalten" },
        { name: "Fahrphysik", description: "Gewicht, Schwerpunkt" },
        { name: "Wirtschaftliches Fahren", description: "Kraftstoffeinsparung" },
        { name: "Fahrstreckenplanung", description: "Routen, Fahrpläne" },
        { name: "Fahrzeugtechnik", description: "Wartung, Inspektion" },
      ], false),
    },
    {
      name: "HUBA.",
      description: "Hebebühnen",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 4, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Hebebühnenbedienung", description: "Grundlagen, Steuerung" },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz" },
        { name: "Wartung", description: "Technische Inspektion" },
        { name: "Arbeitsregeln", description: "Verhalten bei Hebebühnen" },
      ], false),
    },
    {
      name: "L",
      description: "Traktorführerschein bis 40 km/h",
      category: "Traktor",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // L-Specific Zusatzstoff (2)
        { name: "Traktorbedienung", description: "Lenken, Bremsen" },
        { name: "Landwirtschaftsregeln", description: "Vorschriften für Traktoren" },
      ]),
    },
    {
      name: "LADE",
      description: "Ladeeinrichtungen",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 3, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Ladebedienung", description: "Grundlagen, Steuerung" },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz" },
        { name: "Wartung", description: "Technische Inspektion" },
        { name: "Ladevorschriften", description: "Regeln für Ladung" },
      ], false),
    },
    {
      name: "LASI.",
      description: "Ladungssicherung",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 14, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Ladungssicherung", description: "Techniken, Vorschriften" },
        { name: "Sicherheitsausrüstung", description: "Gurte, Netze" },
        { name: "Verpackungsvorschriften", description: "Ladeeinheiten" },
        { name: "Unfallmaßnahmen", description: "Verhalten bei Ladungsverlust" },
      ], false),
    },
    {
      name: "LRC",
      description: "Long Range Certificate",
      category: "Boot",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Funkrecht", description: "Vorschriften für Funk" },
        { name: "Funktechnik", description: "Bedienung Funkgeräte" },
        { name: "Notfallkommunikation", description: "Notrufe, Prozeduren" },
        { name: "Navigation", description: "Funkunterstützte Navigation" },
      ], false),
    },
    {
      name: "MO",
      description: "Mofa-Führerschein",
      category: "Motorrad",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // MO-Specific Zusatzstoff (2)
        { name: "Mofabedienung", description: "Lenken, Bremsen" },
        { name: "Sicherheitsausrüstung MO", description: "Helm, Schutzkleidung" },
      ]),
    },
    {
      name: "MPU",
      description: "Vorbereitung Medizinisch-Psychologische Untersuchung",
      category: "Seminar",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Einführung MPU", description: "Ziele der Untersuchung" },
        { name: "Verkehrspsychologie", description: "Verhalten, Risiken" },
        { name: "Vorbereitung MPU", description: "Fragen, Tests" },
        { name: "Verkehrsrecht", description: "Relevante Gesetze" },
      ], false),
    },
    {
      name: "PERFI",
      description: "Perfektionierung",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 35, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 5, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Fortgeschrittene Fahrtechniken", description: "Optimierung" },
        { name: "Sicherheitsvorschriften", description: "Erweiterte Regeln" },
        { name: "Fahrphysik", description: "Dynamik, Schwerpunkt" },
        { name: "Wirtschaftliches Fahren", description: "Kraftstoffeinsparung" },
      ], false),
    },
    {
      name: "S",
      description: "Sonstige Schulung",
      category: "Sonstiges",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Grundlagen Sonstiges", description: "Allgemeine Schulung" },
        { name: "Sicherheitsregeln", description: "Grundlegende Vorschriften" },
      ], false),
    },
    {
      name: "SBF-B",
      description: "Sportbootführerschein Binnen",
      category: "Boot",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 90 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Schifffahrtsrecht Binnen", description: "Regeln für Binnengewässer" },
        { name: "Navigation Binnen", description: "Karten, Orientierung" },
        { name: "Sicherheitsausrüstung", description: "Rettungswesten, Ausrüstung" },
        { name: "Manövrieren", description: "Anlegen, Wenden" },
      ], false),
    },
    {
      name: "SBFS",
      description: "Sportbootführerschein See",
      category: "Boot",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Schifffahrtsrecht See", description: "Regeln für See" },
        { name: "Navigation See", description: "Karten, GPS" },
        { name: "Sicherheitsausrüstung", description: "Rettungswesten, Ausrüstung" },
        { name: "Manövrieren See", description: "Anlegen, Wenden" },
      ], false),
    },
    {
      name: "SON",
      description: "Sonstige Schulung",
      category: "Sonstiges",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Grundlagen Sonstiges", description: "Allgemeine Schulung" },
        { name: "Sicherheitsregeln", description: "Grundlegende Vorschriften" },
      ], false),
    },
    {
      name: "SRC",
      description: "Short Range Certificate",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 8, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Funkrecht", description: "Vorschriften für Funk" },
        { name: "Funktechnik", description: "Bedienung Funkgeräte" },
        { name: "Notfallkommunikation", description: "Notrufe, Prozeduren" },
      ], false),
    },
    {
      name: "STAP.",
      description: "Staplerschein",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 4, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Staplerbedienung", description: "Grundlagen, Steuerung" },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz" },
        { name: "Wartung", description: "Technische Inspektion" },
        { name: "Ladevorschriften", description: "Regeln für Paletten" },
      ], false),
    },
    {
      name: "T",
      description: "Traktorführerschein bis 60 km/h",
      category: "Traktor",
      is_active: true,
      training_details: [
        { type: "THEORY", mandatory_hours: 14, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 3, mins_per_hour: 45 },
        { type: "BASIC_DRIVING_TASK", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        // T-Specific Zusatzstoff (2)
        { name: "Traktorbedienung T", description: "Lenken, Bremsen" },
        { name: "Anhänger Traktor", description: "Vorschriften für Anhänger" },
      ]),
    },
    {
      name: "UBI",
      description: "UKW-Betriebsfunkzeugnis",
      category: "Boot",
      is_active: false,
      training_details: [
        { type: "THEORY", mandatory_hours: 8, mins_per_hour: 90 },
        { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: buildChapters([
        { name: "Funkrecht", description: "Vorschriften für UKW-Funk" },
        { name: "Funktechnik", description: "Bedienung von Funkgeräten" },
        { name: "Notfallkommunikation", description: "Notrufe, Prozeduren" },
        { name: "Navigation", description: "Funkunterstützte Navigation" },
      ], false),
    },
  ];

  for (const classData of classes) {
    // Check if class already exists
    const existingClass = await prisma.class.findUnique({
      where: { name: classData.name },
      include: { chapters: true },
    });

    if (existingClass) {
      console.log(`⏭️  Class already exists: ${classData.name}`);

      // For many-to-many: Create new chapters and connect them to this class
      // First, disconnect existing chapters from this class
      await prisma.class.update({
        where: { name: classData.name },
        data: {
          description: classData.description,
          category: classData.category,
          is_active: classData.is_active,
          chapters: {
            // Disconnect all existing chapters from this class
            set: [],
          },
        },
      });

      // Now create or connect chapters for this class
      for (const chapterData of classData.chapters) {
        // Check if chapter with same name exists
        const existingChapter = await prisma.chapter.findFirst({
          where: { name: chapterData.name, deleted_at: null },
        });

        if (existingChapter) {
          // Connect existing chapter to this class
          await prisma.chapter.update({
            where: { id: existingChapter.id },
            data: {
              description: chapterData.description,
              type: chapterData.type,
              topic_number: chapterData.topic_number,
              classes: { connect: { id: existingClass.id } },
            },
          });
        } else {
          // Create new chapter connected to this class
          await prisma.chapter.create({
            data: {
              name: chapterData.name,
              description: chapterData.description,
              type: chapterData.type,
              topic_number: chapterData.topic_number,
              classes: { connect: { id: existingClass.id } },
            },
          });
        }
      }
    } else {
      // Create new class with chapters
      const newClass = await prisma.class.create({
        data: {
          name: classData.name,
          description: classData.description,
          category: classData.category,
          is_active: classData.is_active,
          training_details: {
            create: classData.training_details.map(detail => ({
              type: detail.type,
              mandatory_hours: detail.mandatory_hours,
              mins_per_hour: detail.mins_per_hour,
            })),
          },
        },
      });

      // Create chapters and connect them to the new class
      for (const chapterData of classData.chapters) {
        // Check if chapter with same name exists (could be shared across classes)
        const existingChapter = await prisma.chapter.findFirst({
          where: { name: chapterData.name, deleted_at: null },
        });

        if (existingChapter) {
          // Connect existing chapter to this new class
          await prisma.chapter.update({
            where: { id: existingChapter.id },
            data: {
              type: chapterData.type,
              topic_number: chapterData.topic_number,
              classes: { connect: { id: newClass.id } },
            },
          });
        } else {
          // Create new chapter connected to this class
          await prisma.chapter.create({
            data: {
              name: chapterData.name,
              description: chapterData.description,
              type: chapterData.type,
              topic_number: chapterData.topic_number,
              classes: { connect: { id: newClass.id } },
            },
          });
        }
      }

      console.log(`✅ Created class: ${classData.name}`);
    }
  }

  console.log("Classes, Training Details, and Chapters seeded.");
}

/**
 * Main function to run license classes seeding
 */
export async function seedLicenseClasses() {
  try {
    console.log("🌱 Seeding license classes...");

    await seedClasses();

    const totalClasses = await prisma.class.count();

    console.log("🎉 License classes seeding completed!");
    console.log(`📊 Summary:`);
    console.log(`   - License classes: ${totalClasses}`);
  } catch (error) {
    console.error("❌ Error seeding license classes:", error);
    throw error;
  }
}
