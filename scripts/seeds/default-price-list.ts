import prisma from "../../src/prismaClient.js";

/**
 * German Driving School Default Price List Seed Data
 * Based on 2024/2025 German market research
 *
 * Price sources:
 * - ADAC survey 2024
 * - Bundesvereinigung der Fahrlehrerverbände e.V.
 * - Regional price analysis (average across Germany)
 *
 * Note: Prices are averages and may vary significantly by region.
 * Urban areas (Berlin, Munich, Hamburg) typically charge 10-20% more.
 */

const DEFAULT_PRICE_LIST_NAME = "Standardpreisliste 2025";

// Entry type categories mapping
type EntryTypeCategory =
  | "THEORY"
  | "PRACTICE"
  | "SPECIAL_TRIP"
  | "FEE"
  | "MATERIAL"
  | "EXAM"
  | "OTHER";

interface EntryTypeDef {
  name: string;
  category: EntryTypeCategory;
}

// Price list entry types with categories
const entryTypesWithCategories: EntryTypeDef[] = [
  // Fees (Gebühren)
  { name: "Grundbetrag", category: "FEE" },
  { name: "Grundbetrag Erweiterung", category: "FEE" },
  { name: "Grundbetrag Umschreibung", category: "FEE" },
  { name: "Grundbetrag Aufstieg", category: "FEE" },
  { name: "Grundbetrag Wiedererteilung", category: "FEE" },

  // Material
  { name: "Lehrmaterial", category: "MATERIAL" },

  // Theory
  { name: "Unterweisung", category: "THEORY" },
  { name: "Simulatorstunde", category: "THEORY" },

  // Practice
  { name: "Übungsfahrt", category: "PRACTICE" },
  { name: "Übungsfahrt Typ 1", category: "PRACTICE" },
  { name: "Übungsfahrt Typ 2", category: "PRACTICE" },
  { name: "Grundfahraufgabe", category: "PRACTICE" },
  { name: "Schaltstunde", category: "PRACTICE" },
  { name: "Schaltkompetenz", category: "PRACTICE" },
  { name: "Praktische Übung", category: "PRACTICE" },
  { name: "Beobachtungsfahrt", category: "PRACTICE" },
  { name: "Testfahrt", category: "PRACTICE" },
  { name: "Prüfungsfahrt", category: "PRACTICE" },

  // Special trips
  { name: "Überlandfahrt", category: "SPECIAL_TRIP" },
  { name: "Autobahnfahrt", category: "SPECIAL_TRIP" },
  { name: "Nachtfahrt/Beleuchtungsfahrt", category: "SPECIAL_TRIP" },

  // Exams
  { name: "Theoretische Prüfung", category: "EXAM" },
  { name: "Praktische Prüfung", category: "EXAM" },
  { name: "TÜV Gebühr Theorie", category: "EXAM" },
  { name: "TÜV Gebühr Praxis", category: "EXAM" },

  // Other
  { name: "Sonstige/Fehlstunde", category: "OTHER" },
  { name: "Sonstige Kosten", category: "OTHER" },
  { name: "Retourgebühr Bank", category: "OTHER" },
];

/**
 * Default pricing data per class category
 * Prices in EUR
 *
 * main_class_price = Price for primary license acquisition
 * additional_class_price = Price when combined with another class
 * upgrade_price = Price when upgrading from a prerequisite license
 */
interface PriceData {
  main_class_price: number;
  additional_class_price: number;
  upgrade_price: number;
}

// Default prices by entry type and class category
// Format: { [entryType]: { [classCategory]: prices } }
const defaultPrices: Record<string, Record<string, PriceData>> = {
  // ===== GRUNDBETRAG (Base fees) =====
  Grundbetrag: {
    PKW: { main_class_price: 299, additional_class_price: 199, upgrade_price: 149 },
    Motorrad: { main_class_price: 299, additional_class_price: 199, upgrade_price: 149 },
    LKW: { main_class_price: 399, additional_class_price: 299, upgrade_price: 199 },
    Bus: { main_class_price: 449, additional_class_price: 349, upgrade_price: 249 },
    Traktor: { main_class_price: 249, additional_class_price: 149, upgrade_price: 99 },
    Boot: { main_class_price: 199, additional_class_price: 149, upgrade_price: 99 },
    Drohne: { main_class_price: 149, additional_class_price: 99, upgrade_price: 49 },
    Seminar: { main_class_price: 199, additional_class_price: 149, upgrade_price: 99 },
    Qualifikation: { main_class_price: 249, additional_class_price: 199, upgrade_price: 149 },
    Sonstiges: { main_class_price: 199, additional_class_price: 149, upgrade_price: 99 },
  },

  "Grundbetrag Erweiterung": {
    PKW: { main_class_price: 199, additional_class_price: 149, upgrade_price: 99 },
    Motorrad: { main_class_price: 199, additional_class_price: 149, upgrade_price: 99 },
    LKW: { main_class_price: 299, additional_class_price: 199, upgrade_price: 149 },
    Bus: { main_class_price: 349, additional_class_price: 249, upgrade_price: 199 },
    Traktor: { main_class_price: 149, additional_class_price: 99, upgrade_price: 49 },
    Boot: { main_class_price: 149, additional_class_price: 99, upgrade_price: 49 },
    Drohne: { main_class_price: 99, additional_class_price: 49, upgrade_price: 29 },
    Seminar: { main_class_price: 149, additional_class_price: 99, upgrade_price: 49 },
    Qualifikation: { main_class_price: 199, additional_class_price: 149, upgrade_price: 99 },
    Sonstiges: { main_class_price: 149, additional_class_price: 99, upgrade_price: 49 },
  },

  "Grundbetrag Aufstieg": {
    PKW: { main_class_price: 149, additional_class_price: 99, upgrade_price: 49 },
    Motorrad: { main_class_price: 149, additional_class_price: 99, upgrade_price: 49 },
    LKW: { main_class_price: 249, additional_class_price: 149, upgrade_price: 99 },
    Bus: { main_class_price: 299, additional_class_price: 199, upgrade_price: 149 },
    Traktor: { main_class_price: 99, additional_class_price: 49, upgrade_price: 29 },
    Boot: { main_class_price: 99, additional_class_price: 49, upgrade_price: 29 },
    Drohne: { main_class_price: 49, additional_class_price: 29, upgrade_price: 19 },
    Seminar: { main_class_price: 99, additional_class_price: 49, upgrade_price: 29 },
    Qualifikation: { main_class_price: 149, additional_class_price: 99, upgrade_price: 49 },
    Sonstiges: { main_class_price: 99, additional_class_price: 49, upgrade_price: 29 },
  },

  // ===== LEHRMATERIAL (Teaching materials) =====
  Lehrmaterial: {
    PKW: { main_class_price: 79, additional_class_price: 49, upgrade_price: 29 },
    Motorrad: { main_class_price: 79, additional_class_price: 49, upgrade_price: 29 },
    LKW: { main_class_price: 99, additional_class_price: 69, upgrade_price: 49 },
    Bus: { main_class_price: 99, additional_class_price: 69, upgrade_price: 49 },
    Traktor: { main_class_price: 49, additional_class_price: 29, upgrade_price: 19 },
    Boot: { main_class_price: 59, additional_class_price: 39, upgrade_price: 29 },
    Drohne: { main_class_price: 49, additional_class_price: 29, upgrade_price: 19 },
    Seminar: { main_class_price: 49, additional_class_price: 29, upgrade_price: 19 },
    Qualifikation: { main_class_price: 69, additional_class_price: 49, upgrade_price: 29 },
    Sonstiges: { main_class_price: 49, additional_class_price: 29, upgrade_price: 19 },
  },

  // ===== ÜBUNGSFAHRT (Practice driving) =====
  Übungsfahrt: {
    PKW: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    Motorrad: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    LKW: { main_class_price: 115, additional_class_price: 105, upgrade_price: 95 },
    Bus: { main_class_price: 125, additional_class_price: 115, upgrade_price: 105 },
    Traktor: { main_class_price: 55, additional_class_price: 50, upgrade_price: 45 },
    Boot: { main_class_price: 75, additional_class_price: 65, upgrade_price: 55 },
    Drohne: { main_class_price: 45, additional_class_price: 35, upgrade_price: 25 },
    Seminar: { main_class_price: 55, additional_class_price: 45, upgrade_price: 35 },
    Qualifikation: { main_class_price: 65, additional_class_price: 55, upgrade_price: 45 },
    Sonstiges: { main_class_price: 55, additional_class_price: 45, upgrade_price: 35 },
  },

  // ===== SONDERFAHRTEN (Special trips) =====
  Überlandfahrt: {
    PKW: { main_class_price: 75, additional_class_price: 70, upgrade_price: 65 },
    Motorrad: { main_class_price: 75, additional_class_price: 70, upgrade_price: 65 },
    LKW: { main_class_price: 125, additional_class_price: 115, upgrade_price: 105 },
    Bus: { main_class_price: 135, additional_class_price: 125, upgrade_price: 115 },
    Traktor: { main_class_price: 65, additional_class_price: 55, upgrade_price: 50 },
    Boot: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Drohne: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Sonstiges: { main_class_price: 65, additional_class_price: 55, upgrade_price: 50 },
  },

  Autobahnfahrt: {
    PKW: { main_class_price: 75, additional_class_price: 70, upgrade_price: 65 },
    Motorrad: { main_class_price: 75, additional_class_price: 70, upgrade_price: 65 },
    LKW: { main_class_price: 125, additional_class_price: 115, upgrade_price: 105 },
    Bus: { main_class_price: 135, additional_class_price: 125, upgrade_price: 115 },
    Traktor: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Boot: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Drohne: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Sonstiges: { main_class_price: 65, additional_class_price: 55, upgrade_price: 50 },
  },

  "Nachtfahrt/Beleuchtungsfahrt": {
    PKW: { main_class_price: 75, additional_class_price: 70, upgrade_price: 65 },
    Motorrad: { main_class_price: 75, additional_class_price: 70, upgrade_price: 65 },
    LKW: { main_class_price: 125, additional_class_price: 115, upgrade_price: 105 },
    Bus: { main_class_price: 135, additional_class_price: 125, upgrade_price: 115 },
    Traktor: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Boot: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Drohne: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Sonstiges: { main_class_price: 65, additional_class_price: 55, upgrade_price: 50 },
  },

  // ===== PRÜFUNGSFAHRT (Exam driving) =====
  Prüfungsfahrt: {
    PKW: { main_class_price: 180, additional_class_price: 150, upgrade_price: 120 },
    Motorrad: { main_class_price: 180, additional_class_price: 150, upgrade_price: 120 },
    LKW: { main_class_price: 290, additional_class_price: 260, upgrade_price: 230 },
    Bus: { main_class_price: 320, additional_class_price: 290, upgrade_price: 260 },
    Traktor: { main_class_price: 140, additional_class_price: 110, upgrade_price: 90 },
    Boot: { main_class_price: 150, additional_class_price: 120, upgrade_price: 100 },
    Drohne: { main_class_price: 100, additional_class_price: 80, upgrade_price: 60 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 180, additional_class_price: 150, upgrade_price: 120 },
    Sonstiges: { main_class_price: 140, additional_class_price: 110, upgrade_price: 90 },
  },

  // ===== THEORETISCHE PRÜFUNG (Theory exam fee) =====
  "Theoretische Prüfung": {
    PKW: { main_class_price: 50, additional_class_price: 40, upgrade_price: 30 },
    Motorrad: { main_class_price: 50, additional_class_price: 40, upgrade_price: 30 },
    LKW: { main_class_price: 70, additional_class_price: 60, upgrade_price: 50 },
    Bus: { main_class_price: 70, additional_class_price: 60, upgrade_price: 50 },
    Traktor: { main_class_price: 40, additional_class_price: 30, upgrade_price: 20 },
    Boot: { main_class_price: 40, additional_class_price: 30, upgrade_price: 20 },
    Drohne: { main_class_price: 30, additional_class_price: 20, upgrade_price: 10 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 50, additional_class_price: 40, upgrade_price: 30 },
    Sonstiges: { main_class_price: 40, additional_class_price: 30, upgrade_price: 20 },
  },

  // ===== PRAKTISCHE PRÜFUNG (Practical exam fee) =====
  "Praktische Prüfung": {
    PKW: { main_class_price: 130, additional_class_price: 110, upgrade_price: 90 },
    Motorrad: { main_class_price: 130, additional_class_price: 110, upgrade_price: 90 },
    LKW: { main_class_price: 200, additional_class_price: 180, upgrade_price: 160 },
    Bus: { main_class_price: 220, additional_class_price: 200, upgrade_price: 180 },
    Traktor: { main_class_price: 100, additional_class_price: 80, upgrade_price: 60 },
    Boot: { main_class_price: 120, additional_class_price: 100, upgrade_price: 80 },
    Drohne: { main_class_price: 80, additional_class_price: 60, upgrade_price: 40 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 130, additional_class_price: 110, upgrade_price: 90 },
    Sonstiges: { main_class_price: 100, additional_class_price: 80, upgrade_price: 60 },
  },

  // ===== TÜV GEBÜHREN =====
  "TÜV Gebühr Theorie": {
    PKW: { main_class_price: 22.49, additional_class_price: 22.49, upgrade_price: 22.49 },
    Motorrad: { main_class_price: 22.49, additional_class_price: 22.49, upgrade_price: 22.49 },
    LKW: { main_class_price: 22.49, additional_class_price: 22.49, upgrade_price: 22.49 },
    Bus: { main_class_price: 22.49, additional_class_price: 22.49, upgrade_price: 22.49 },
    Traktor: { main_class_price: 22.49, additional_class_price: 22.49, upgrade_price: 22.49 },
    Boot: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Drohne: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 22.49, additional_class_price: 22.49, upgrade_price: 22.49 },
    Sonstiges: { main_class_price: 22.49, additional_class_price: 22.49, upgrade_price: 22.49 },
  },

  "TÜV Gebühr Praxis": {
    PKW: { main_class_price: 116.93, additional_class_price: 116.93, upgrade_price: 116.93 },
    Motorrad: { main_class_price: 116.93, additional_class_price: 116.93, upgrade_price: 116.93 },
    LKW: { main_class_price: 176.31, additional_class_price: 176.31, upgrade_price: 176.31 },
    Bus: { main_class_price: 176.31, additional_class_price: 176.31, upgrade_price: 176.31 },
    Traktor: { main_class_price: 116.93, additional_class_price: 116.93, upgrade_price: 116.93 },
    Boot: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Drohne: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: {
      main_class_price: 116.93,
      additional_class_price: 116.93,
      upgrade_price: 116.93,
    },
    Sonstiges: { main_class_price: 116.93, additional_class_price: 116.93, upgrade_price: 116.93 },
  },

  // ===== OTHER =====
  Grundfahraufgabe: {
    PKW: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    Motorrad: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    LKW: { main_class_price: 115, additional_class_price: 105, upgrade_price: 95 },
    Bus: { main_class_price: 125, additional_class_price: 115, upgrade_price: 105 },
    Traktor: { main_class_price: 55, additional_class_price: 50, upgrade_price: 45 },
    Boot: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Drohne: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 65, additional_class_price: 55, upgrade_price: 45 },
    Sonstiges: { main_class_price: 55, additional_class_price: 45, upgrade_price: 35 },
  },

  Schaltstunde: {
    PKW: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    Motorrad: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    LKW: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Bus: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Traktor: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Boot: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Drohne: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Sonstiges: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
  },

  Schaltkompetenz: {
    PKW: { main_class_price: 99, additional_class_price: 89, upgrade_price: 79 },
    Motorrad: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    LKW: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Bus: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Traktor: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Boot: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Drohne: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Sonstiges: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
  },

  Simulatorstunde: {
    PKW: { main_class_price: 45, additional_class_price: 40, upgrade_price: 35 },
    Motorrad: { main_class_price: 45, additional_class_price: 40, upgrade_price: 35 },
    LKW: { main_class_price: 75, additional_class_price: 65, upgrade_price: 55 },
    Bus: { main_class_price: 75, additional_class_price: 65, upgrade_price: 55 },
    Traktor: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Boot: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Drohne: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 45, additional_class_price: 40, upgrade_price: 35 },
    Sonstiges: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
  },

  Testfahrt: {
    PKW: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    Motorrad: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    LKW: { main_class_price: 115, additional_class_price: 105, upgrade_price: 95 },
    Bus: { main_class_price: 125, additional_class_price: 115, upgrade_price: 105 },
    Traktor: { main_class_price: 55, additional_class_price: 50, upgrade_price: 45 },
    Boot: { main_class_price: 75, additional_class_price: 65, upgrade_price: 55 },
    Drohne: { main_class_price: 45, additional_class_price: 35, upgrade_price: 25 },
    Seminar: { main_class_price: 55, additional_class_price: 45, upgrade_price: 35 },
    Qualifikation: { main_class_price: 65, additional_class_price: 55, upgrade_price: 45 },
    Sonstiges: { main_class_price: 55, additional_class_price: 45, upgrade_price: 35 },
  },

  "Sonstige/Fehlstunde": {
    PKW: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    Motorrad: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    LKW: { main_class_price: 115, additional_class_price: 105, upgrade_price: 95 },
    Bus: { main_class_price: 125, additional_class_price: 115, upgrade_price: 105 },
    Traktor: { main_class_price: 55, additional_class_price: 50, upgrade_price: 45 },
    Boot: { main_class_price: 75, additional_class_price: 65, upgrade_price: 55 },
    Drohne: { main_class_price: 45, additional_class_price: 35, upgrade_price: 25 },
    Seminar: { main_class_price: 55, additional_class_price: 45, upgrade_price: 35 },
    Qualifikation: { main_class_price: 65, additional_class_price: 55, upgrade_price: 45 },
    Sonstiges: { main_class_price: 55, additional_class_price: 45, upgrade_price: 35 },
  },

  "Retourgebühr Bank": {
    PKW: { main_class_price: 15, additional_class_price: 15, upgrade_price: 15 },
    Motorrad: { main_class_price: 15, additional_class_price: 15, upgrade_price: 15 },
    LKW: { main_class_price: 15, additional_class_price: 15, upgrade_price: 15 },
    Bus: { main_class_price: 15, additional_class_price: 15, upgrade_price: 15 },
    Traktor: { main_class_price: 15, additional_class_price: 15, upgrade_price: 15 },
    Boot: { main_class_price: 15, additional_class_price: 15, upgrade_price: 15 },
    Drohne: { main_class_price: 15, additional_class_price: 15, upgrade_price: 15 },
    Seminar: { main_class_price: 15, additional_class_price: 15, upgrade_price: 15 },
    Qualifikation: { main_class_price: 15, additional_class_price: 15, upgrade_price: 15 },
    Sonstiges: { main_class_price: 15, additional_class_price: 15, upgrade_price: 15 },
  },

  "Sonstige Kosten": {
    PKW: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Motorrad: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    LKW: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Bus: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Traktor: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Boot: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Drohne: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Sonstiges: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
  },

  Unterweisung: {
    PKW: { main_class_price: 30, additional_class_price: 25, upgrade_price: 20 },
    Motorrad: { main_class_price: 30, additional_class_price: 25, upgrade_price: 20 },
    LKW: { main_class_price: 35, additional_class_price: 30, upgrade_price: 25 },
    Bus: { main_class_price: 35, additional_class_price: 30, upgrade_price: 25 },
    Traktor: { main_class_price: 25, additional_class_price: 20, upgrade_price: 15 },
    Boot: { main_class_price: 30, additional_class_price: 25, upgrade_price: 20 },
    Drohne: { main_class_price: 25, additional_class_price: 20, upgrade_price: 15 },
    Seminar: { main_class_price: 30, additional_class_price: 25, upgrade_price: 20 },
    Qualifikation: { main_class_price: 30, additional_class_price: 25, upgrade_price: 20 },
    Sonstiges: { main_class_price: 25, additional_class_price: 20, upgrade_price: 15 },
  },

  "Praktische Übung": {
    PKW: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    Motorrad: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    LKW: { main_class_price: 115, additional_class_price: 105, upgrade_price: 95 },
    Bus: { main_class_price: 125, additional_class_price: 115, upgrade_price: 105 },
    Traktor: { main_class_price: 55, additional_class_price: 50, upgrade_price: 45 },
    Boot: { main_class_price: 75, additional_class_price: 65, upgrade_price: 55 },
    Drohne: { main_class_price: 45, additional_class_price: 35, upgrade_price: 25 },
    Seminar: { main_class_price: 55, additional_class_price: 45, upgrade_price: 35 },
    Qualifikation: { main_class_price: 65, additional_class_price: 55, upgrade_price: 45 },
    Sonstiges: { main_class_price: 55, additional_class_price: 45, upgrade_price: 35 },
  },

  Beobachtungsfahrt: {
    PKW: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    Motorrad: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    LKW: { main_class_price: 115, additional_class_price: 105, upgrade_price: 95 },
    Bus: { main_class_price: 125, additional_class_price: 115, upgrade_price: 105 },
    Traktor: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Boot: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Drohne: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Seminar: { main_class_price: 55, additional_class_price: 45, upgrade_price: 35 },
    Qualifikation: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Sonstiges: { main_class_price: 55, additional_class_price: 45, upgrade_price: 35 },
  },

  "Übungsfahrt Typ 1": {
    PKW: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    Motorrad: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    LKW: { main_class_price: 115, additional_class_price: 105, upgrade_price: 95 },
    Bus: { main_class_price: 125, additional_class_price: 115, upgrade_price: 105 },
    Traktor: { main_class_price: 55, additional_class_price: 50, upgrade_price: 45 },
    Boot: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Drohne: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 65, additional_class_price: 55, upgrade_price: 45 },
    Sonstiges: { main_class_price: 55, additional_class_price: 45, upgrade_price: 35 },
  },

  "Übungsfahrt Typ 2": {
    PKW: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    Motorrad: { main_class_price: 65, additional_class_price: 60, upgrade_price: 55 },
    LKW: { main_class_price: 115, additional_class_price: 105, upgrade_price: 95 },
    Bus: { main_class_price: 125, additional_class_price: 115, upgrade_price: 105 },
    Traktor: { main_class_price: 55, additional_class_price: 50, upgrade_price: 45 },
    Boot: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Drohne: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Seminar: { main_class_price: 0, additional_class_price: 0, upgrade_price: 0 },
    Qualifikation: { main_class_price: 65, additional_class_price: 55, upgrade_price: 45 },
    Sonstiges: { main_class_price: 55, additional_class_price: 45, upgrade_price: 35 },
  },
};

// Default fallback prices for any entry type not specifically defined
const fallbackPrices: PriceData = {
  main_class_price: 50,
  additional_class_price: 40,
  upgrade_price: 30,
};

/**
 * Auto-booking configuration for registration fees
 *
 * auto_book_on_registration: When true, this fee is automatically charged when a student registers
 * charge_per_class: When true, the fee is charged for each class the student enrolls in
 *                   When false, the fee is charged once regardless of number of classes
 */
interface AutoBookConfig {
  auto_book_on_registration: boolean;
  charge_per_class: boolean;
}

const AUTO_BOOK_CONFIG: Record<string, AutoBookConfig> = {
  // Grundbetrag - One-time registration fee per student (not per class)
  Grundbetrag: { auto_book_on_registration: true, charge_per_class: false },

  // Lehrmaterial - Teaching materials charged per class
  Lehrmaterial: { auto_book_on_registration: true, charge_per_class: true },

  // These are NOT auto-booked (optional services)
  "Grundbetrag Erweiterung": { auto_book_on_registration: false, charge_per_class: false },
  "Grundbetrag Umschreibung": { auto_book_on_registration: false, charge_per_class: false },
  "Grundbetrag Aufstieg": { auto_book_on_registration: false, charge_per_class: false },
  "Grundbetrag Wiedererteilung": { auto_book_on_registration: false, charge_per_class: false },
};

/**
 * Update entry types with categories
 */
async function updateEntryTypeCategories() {
  console.log("📁 Updating entry type categories...");

  let updated = 0;
  for (const entryType of entryTypesWithCategories) {
    const existing = await prisma.priceListEntryType.findUnique({
      where: { name: entryType.name },
    });

    if (existing) {
      await prisma.priceListEntryType.update({
        where: { name: entryType.name },
        data: { category: entryType.category },
      });
      updated++;
    }
  }

  console.log(`   ✅ Updated ${updated} entry type categories`);
}

/**
 * Create or get the default price list
 */
async function getOrCreateDefaultPriceList(): Promise<string> {
  // Check if default price list exists
  const existing = await prisma.priceList.findFirst({
    where: {
      name: DEFAULT_PRICE_LIST_NAME,
      deleted_at: null,
    },
  });

  if (existing) {
    console.log(`⏭️  Default price list already exists: ${existing.name}`);
    return existing.id;
  }

  // Create new default price list
  const newPriceList = await prisma.priceList.create({
    data: {
      name: DEFAULT_PRICE_LIST_NAME,
      is_standard: true,
    },
  });

  console.log(`✅ Created default price list: ${newPriceList.name}`);
  return newPriceList.id;
}

/**
 * Get the default tax rate (19% MwSt - Standard German VAT)
 */
async function getDefaultTaxRate(): Promise<string> {
  // Get the standard 19% VAT rate
  const standardTax = await prisma.taxRate.findFirst({
    where: {
      rate: 19,
      deleted_at: null,
    },
  });

  if (standardTax) {
    console.log(`📋 Using tax rate: ${standardTax.rate}% (${standardTax.description})`);
    return standardTax.id;
  }

  // Fallback to any tax rate
  const anyTaxRate = await prisma.taxRate.findFirst({
    where: { deleted_at: null },
  });

  if (anyTaxRate) {
    console.log(`⚠️  19% tax rate not found, using: ${anyTaxRate.rate}%`);
    return anyTaxRate.id;
  }

  throw new Error("No tax rate found in database. Please run tax-and-pricing seed first.");
}

/**
 * Seed price list items for all classes
 */
async function seedPriceListItems(priceListId: string, taxRateId: string) {
  console.log("💰 Seeding price list items...");

  // Get all classes
  const allClasses = await prisma.class.findMany({
    where: { deleted_at: null },
    select: { id: true, name: true, category: true, is_active: true },
  });

  // Get all entry types
  const allEntryTypes = await prisma.priceListEntryType.findMany({
    where: { deleted_at: null },
    select: { id: true, name: true },
  });

  console.log(`📋 Found ${allClasses.length} classes and ${allEntryTypes.length} entry types`);

  let created = 0;
  let skipped = 0;

  for (const cls of allClasses) {
    for (const entryType of allEntryTypes) {
      // Check if this price list item already exists
      const existing = await prisma.priceListItem.findFirst({
        where: {
          price_list_id: priceListId,
          class_id: cls.id,
          entry_type_id: entryType.id,
          deleted_at: null,
        },
      });

      if (existing) {
        skipped++;
        continue;
      }

      // Get prices for this entry type and class category
      const entryPrices = defaultPrices[entryType.name];
      const categoryPrices = entryPrices?.[cls.category] || fallbackPrices;

      // Skip if all prices are 0 (not applicable)
      if (
        categoryPrices.main_class_price === 0 &&
        categoryPrices.additional_class_price === 0 &&
        categoryPrices.upgrade_price === 0
      ) {
        skipped++;
        continue;
      }

      // Get auto-booking configuration for this entry type
      const autoBookConfig = AUTO_BOOK_CONFIG[entryType.name];

      // Create price list item
      await prisma.priceListItem.create({
        data: {
          price_list_id: priceListId,
          class_id: cls.id,
          entry_type_id: entryType.id,
          tax_rate_id: taxRateId,
          description: `${entryType.name} - ${cls.name}`,
          main_class_price: categoryPrices.main_class_price,
          additional_class_price: categoryPrices.additional_class_price,
          upgrade_price: categoryPrices.upgrade_price,
          status: "ACTIVE",
          print_contract: false,
          auto_book_on_registration: autoBookConfig?.auto_book_on_registration ?? false,
          charge_per_class: autoBookConfig?.charge_per_class ?? false,
        },
      });

      created++;
    }
  }

  console.log(`\n📊 Price List Items Summary:`);
  console.log(`   ✅ Created: ${created}`);
  console.log(`   ⏭️  Skipped (existing or N/A): ${skipped}`);
}

/**
 * Update existing price list items with auto-booking configuration
 * This updates items that may have been created before the auto-booking feature was added
 */
async function updateAutoBookingConfig() {
  console.log("🔄 Updating auto-booking configuration for existing items...");

  // Get all entry types that have auto-booking config
  const entryTypesWithAutoBook = await prisma.priceListEntryType.findMany({
    where: {
      name: { in: Object.keys(AUTO_BOOK_CONFIG) },
      deleted_at: null,
    },
    select: { id: true, name: true },
  });

  let updated = 0;

  for (const entryType of entryTypesWithAutoBook) {
    const config = AUTO_BOOK_CONFIG[entryType.name];
    if (!config) continue;

    const result = await prisma.priceListItem.updateMany({
      where: {
        entry_type_id: entryType.id,
        deleted_at: null,
      },
      data: {
        auto_book_on_registration: config.auto_book_on_registration,
        charge_per_class: config.charge_per_class,
      },
    });

    if (result.count > 0) {
      console.log(
        `   ✅ Updated ${result.count} items for "${entryType.name}" ` +
          `(auto_book: ${config.auto_book_on_registration}, per_class: ${config.charge_per_class})`
      );
      updated += result.count;
    }
  }

  console.log(`   📊 Total items updated with auto-booking config: ${updated}`);
  return updated;
}

/**
 * Main export function
 */
export async function seedDefaultPriceList() {
  try {
    console.log("🌱 Seeding default price list...\n");

    // Update entry type categories
    await updateEntryTypeCategories();

    // Get or create the default price list
    const priceListId = await getOrCreateDefaultPriceList();

    // Get the default tax rate
    const taxRateId = await getDefaultTaxRate();

    // Seed price list items
    await seedPriceListItems(priceListId, taxRateId);

    // Update existing items with auto-booking configuration
    await updateAutoBookingConfig();

    // Print summary
    const totalItems = await prisma.priceListItem.count({
      where: { price_list_id: priceListId, deleted_at: null },
    });

    console.log(`\n🎉 Price list seeding completed!`);
    console.log(`📊 Total items in "${DEFAULT_PRICE_LIST_NAME}": ${totalItems}`);
  } catch (error) {
    console.error("❌ Error seeding price list:", error);
    throw error;
  }
}

/**
 * Export the auto-booking update function for standalone use
 */
export { updateAutoBookingConfig };

// Allow running directly
const isDirectRun =
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("default-price-list.ts");

if (isDirectRun) {
  seedDefaultPriceList()
    .then(() => {
      console.log("\n✅ Direct execution completed");
      process.exit(0);
    })
    .catch(error => {
      console.error("❌ Direct execution failed:", error);
      process.exit(1);
    });
}
