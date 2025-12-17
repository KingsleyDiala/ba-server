/**
 * Utility functions for localizing enum values
 * Provides translations for ComplianceDocumentType, TrainingHoursType, and other enums
 */

import type { ComplianceDocumentType, TrainingHoursType } from "@prisma/client";

// ============================================================================
// Compliance Document Type Translations
// ============================================================================

const complianceDocumentTypeTranslations = {
  en: {
    FIRST_AID: "First Aid Course",
    EYE_TEST_GROUP1: "Eye Test (Group 1)",
    EYE_TEST_GROUP2: "Eye Test (Group 2)",
    MEDICAL_EXAM: "Medical Examination",
    BIOMETRIC_PHOTO: "Biometric Photo",
  },
  de: {
    FIRST_AID: "Erste-Hilfe-Kurs",
    EYE_TEST_GROUP1: "Sehtest (Gruppe 1)",
    EYE_TEST_GROUP2: "Sehtest (Gruppe 2)",
    MEDICAL_EXAM: "Ärztliche Untersuchung",
    BIOMETRIC_PHOTO: "Biometrisches Passbild",
  },
} as const;

export function localizeComplianceDocumentType(
  type: ComplianceDocumentType,
  language: "en" | "de" = "en"
): string {
  return complianceDocumentTypeTranslations[language][type] || type;
}

// ============================================================================
// Training Hours Type Translations
// ============================================================================

const trainingHoursTypeTranslations = {
  en: {
    THEORY: "Theory",
    PRACTICAL: "Practical Driving",
    SIMULATOR: "Simulator",
    SPECIAL_HIGHWAY: "Highway Special Drive",
    SPECIAL_RURAL: "Cross-Country Special Drive",
    SPECIAL_NIGHT: "Night Special Drive",
    BASIC_DRIVING_TASK: "Basic Driving Task",
    PRACTICE_TYPE1: "Practice Drive Type 1",
    PRACTICE_TYPE2: "Practice Drive Type 2",
    MANUAL_TRANSMISSION: "Manual Transmission",
    MANUAL_COMPETENCY: "Manual Competency Test",
    TEST_DRIVE: "Test Drive",
    OBSERVATION: "Observation Drive",
    PRACTICAL_EXERCISE: "Practical Exercise",
    EXAM_DRIVE: "Exam Drive",
    MISSED_LESSON: "Missed Lesson",
    OTHER: "Other",
  },
  de: {
    THEORY: "Theorie",
    PRACTICAL: "Übungsfahrt",
    SIMULATOR: "Simulatorstunde",
    SPECIAL_HIGHWAY: "Autobahnfahrt",
    SPECIAL_RURAL: "Überlandfahrt",
    SPECIAL_NIGHT: "Nachtfahrt",
    BASIC_DRIVING_TASK: "Grundfahraufgabe",
    PRACTICE_TYPE1: "Übungsfahrt Typ 1",
    PRACTICE_TYPE2: "Übungsfahrt Typ 2",
    MANUAL_TRANSMISSION: "Schaltstunde",
    MANUAL_COMPETENCY: "Schaltkompetenz",
    TEST_DRIVE: "Testfahrt",
    OBSERVATION: "Beobachtungsfahrt",
    PRACTICAL_EXERCISE: "Praktische Übung",
    EXAM_DRIVE: "Prüfungsfahrt",
    MISSED_LESSON: "Fehlstunde",
    OTHER: "Sonstige",
  },
} as const;

export function localizeTrainingHoursType(
  type: TrainingHoursType,
  language: "en" | "de" = "en"
): string {
  return trainingHoursTypeTranslations[language][type] || type;
}

// ============================================================================
// Batch Localization Functions
// ============================================================================

/**
 * Localize an array of compliance document types
 */
export function localizeComplianceDocumentTypes(
  types: ComplianceDocumentType[],
  language: "en" | "de" = "en"
): string[] {
  return types.map(type => localizeComplianceDocumentType(type, language));
}

/**
 * Localize an array of training hours types
 */
export function localizeTrainingHoursTypes(
  types: TrainingHoursType[],
  language: "en" | "de" = "en"
): string[] {
  return types.map(type => localizeTrainingHoursType(type, language));
}
