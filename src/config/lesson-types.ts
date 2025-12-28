/**
 * Lesson Type Configuration
 *
 * Defines lesson types and their requirements for the booking system.
 * Used for validation of vehicle requirements, duration limits, and pricing.
 */

export enum LessonType {
  NORMAL = "NORMAL",
  HIGHWAY = "HIGHWAY",
  OVERLAND = "OVERLAND",
  NIGHT = "NIGHT",
  SPECIAL = "SPECIAL",
  EXAM = "EXAM",
  THEORY = "THEORY",
  SIMULATOR = "SIMULATOR",
}

export interface LessonTypeConfig {
  /** Whether this lesson type requires a vehicle */
  requiresVehicle: boolean;
  /** Price multiplier relative to base rate */
  priceMultiplier: number;
  /** Minimum allowed duration in minutes */
  minDurationMinutes: number;
  /** Maximum allowed duration in minutes */
  maxDurationMinutes: number;
  /** German display name */
  displayNameDe: string;
  /** English display name */
  displayNameEn: string;
}

export const LESSON_TYPE_CONFIG: Record<LessonType, LessonTypeConfig> = {
  [LessonType.NORMAL]: {
    requiresVehicle: true,
    priceMultiplier: 1.0,
    minDurationMinutes: 45,
    maxDurationMinutes: 135,
    displayNameDe: "Normale Fahrstunde",
    displayNameEn: "Normal Lesson",
  },
  [LessonType.HIGHWAY]: {
    requiresVehicle: true,
    priceMultiplier: 1.2,
    minDurationMinutes: 90,
    maxDurationMinutes: 180,
    displayNameDe: "Autobahnfahrt",
    displayNameEn: "Highway Driving",
  },
  [LessonType.OVERLAND]: {
    requiresVehicle: true,
    priceMultiplier: 1.2,
    minDurationMinutes: 90,
    maxDurationMinutes: 180,
    displayNameDe: "Überlandfahrt",
    displayNameEn: "Overland Driving",
  },
  [LessonType.NIGHT]: {
    requiresVehicle: true,
    priceMultiplier: 1.2,
    minDurationMinutes: 45,
    maxDurationMinutes: 135,
    displayNameDe: "Nachtfahrt",
    displayNameEn: "Night Driving",
  },
  [LessonType.SPECIAL]: {
    requiresVehicle: true,
    priceMultiplier: 1.3,
    minDurationMinutes: 45,
    maxDurationMinutes: 180,
    displayNameDe: "Sonderfahrt",
    displayNameEn: "Special Driving",
  },
  [LessonType.EXAM]: {
    requiresVehicle: true,
    priceMultiplier: 1.5,
    minDurationMinutes: 45,
    maxDurationMinutes: 90,
    displayNameDe: "Prüfungsfahrt",
    displayNameEn: "Exam Driving",
  },
  [LessonType.THEORY]: {
    requiresVehicle: false,
    priceMultiplier: 0.8,
    minDurationMinutes: 45,
    maxDurationMinutes: 90,
    displayNameDe: "Theorieunterricht",
    displayNameEn: "Theory Lesson",
  },
  [LessonType.SIMULATOR]: {
    requiresVehicle: false,
    priceMultiplier: 0.9,
    minDurationMinutes: 45,
    maxDurationMinutes: 90,
    displayNameDe: "Simulatorfahrt",
    displayNameEn: "Simulator Lesson",
  },
};

/**
 * All possible rejection reasons as a const array
 */
export const REJECTION_REASONS = [
  "NOT_AVAILABLE",
  "CHOOSE_DIFFERENT_TIME",
  "VEHICLE_NOT_AVAILABLE",
  "OTHER_PRIORITY",
  "STUDENT_NOT_READY",
  "WEATHER_CONDITIONS",
  "PERSONAL_REASONS",
  "OTHER",
] as const;

export type RejectionReasonType = (typeof REJECTION_REASONS)[number];

/**
 * Check if a lesson type requires a vehicle
 */
export function lessonTypeRequiresVehicle(lessonType: string): boolean {
  const config = LESSON_TYPE_CONFIG[lessonType as LessonType];
  return config?.requiresVehicle ?? true; // Default to true for unknown types (safety)
}

/**
 * Get lesson type configuration, or null if invalid type
 */
export function getLessonTypeConfig(lessonType: string): LessonTypeConfig | null {
  return LESSON_TYPE_CONFIG[lessonType as LessonType] ?? null;
}

/**
 * Validate lesson duration against type limits
 */
export function validateLessonDuration(
  lessonType: string,
  durationMinutes: number
): {
  valid: boolean;
  minDuration: number;
  maxDuration: number;
} {
  const config = getLessonTypeConfig(lessonType);

  if (!config) {
    // Unknown lesson type - use default limits
    return {
      valid: durationMinutes >= 45 && durationMinutes <= 180,
      minDuration: 45,
      maxDuration: 180,
    };
  }

  return {
    valid:
      durationMinutes >= config.minDurationMinutes && durationMinutes <= config.maxDurationMinutes,
    minDuration: config.minDurationMinutes,
    maxDuration: config.maxDurationMinutes,
  };
}

/**
 * Get all valid lesson type values
 */
export function getValidLessonTypes(): string[] {
  return Object.values(LessonType);
}

/**
 * Check if a string is a valid lesson type
 */
export function isValidLessonType(lessonType: string): lessonType is LessonType {
  return Object.values(LessonType).includes(lessonType as LessonType);
}
