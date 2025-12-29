/**
 * Fahrschule Test Fixtures
 * Shared test data for fahrschule-related service tests
 */

import { addDays, subDays, format } from "date-fns";

// ============= Date Helpers =============

/**
 * Get a future date that falls on a specific day of the week
 * @param dayOfWeek - 0 = Sunday, 1 = Monday, ..., 6 = Saturday
 * @param weeksAhead - Number of weeks ahead (default: 1)
 */
export function getFutureWeekday(dayOfWeek: number, weeksAhead = 1): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let result = today;

  // Find the next occurrence of the target day
  while (result.getDay() !== dayOfWeek) {
    result = addDays(result, 1);
  }

  // Add additional weeks if requested
  if (weeksAhead > 1) {
    result = addDays(result, (weeksAhead - 1) * 7);
  }

  // Make sure it's in the future
  if (result <= today) {
    result = addDays(result, 7);
  }

  return result;
}

/**
 * Get a future Monday for testing
 */
export function getFutureMonday(): Date {
  return getFutureWeekday(1);
}

/**
 * Get a future Tuesday for testing (for cases where Monday has regular availability)
 */
export function getFutureTuesday(): Date {
  return getFutureWeekday(2);
}

/**
 * Get tomorrow's date
 */
export function getTomorrow(): Date {
  return addDays(new Date(), 1);
}

/**
 * Get yesterday's date
 */
export function getYesterday(): Date {
  return subDays(new Date(), 1);
}

/**
 * Format a date to YYYY-MM-DD string
 */
export function formatDateString(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/**
 * Create a datetime for a specific time on a given date
 */
export function createDateTime(date: Date, time: string): Date {
  const dateStr = formatDateString(date);
  return new Date(`${dateStr}T${time}:00`);
}

// ============= Mock Decimal Helper =============

/**
 * Helper to create a mock Decimal-like object for tests
 * Mimics Prisma.Decimal behavior for greaterThan and toNumber
 */
export function mockDecimal(value: number) {
  return {
    toNumber: () => value,
    toString: () => value.toString(),
    valueOf: () => value,
    greaterThan: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return value > otherValue;
    },
    lessThan: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return value < otherValue;
    },
    equals: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return value === otherValue;
    },
  };
}

// ============= Mock ID Generators =============

const idCounters: Record<string, number> = {};

/**
 * Generate a unique mock ID for testing
 */
export function mockId(prefix = "mock"): string {
  if (!idCounters[prefix]) {
    idCounters[prefix] = 0;
  }
  idCounters[prefix]++;
  return `${prefix}-${idCounters[prefix]}`;
}

/**
 * Reset all ID counters (call in beforeEach)
 */
export function resetMockIds(): void {
  Object.keys(idCounters).forEach((key) => delete idCounters[key]);
}

// ============= Standard Mock Data =============

export const DEFAULT_INSTRUCTOR_ID = "instructor-1";
export const DEFAULT_STUDENT_ID = "student-1";
export const DEFAULT_CLASS_ID = "class-1";
export const DEFAULT_ACCOUNT_ID = "account-1";

/**
 * Default booking settings for instructors
 */
export const defaultBookingSettings = {
  id: "settings-1",
  instructor_id: DEFAULT_INSTRUCTOR_ID,
  auto_approve: false,
  request_expiry_hours: 24,
  booking_window_days: 14,
  min_notice_hours: 0,
};

/**
 * Default weekly availability (Monday 09:00-12:00)
 */
export const defaultMondayAvailability = [
  {
    day: "MONDAY",
    is_available: true,
    from_time: "09:00",
    till_time: "12:00",
    deleted_at: null,
  },
];

/**
 * Full week availability for comprehensive testing
 */
export const fullWeekAvailability = [
  { day: "MONDAY", is_available: true, from_time: "08:00", till_time: "17:00", deleted_at: null },
  { day: "TUESDAY", is_available: true, from_time: "08:00", till_time: "17:00", deleted_at: null },
  { day: "WEDNESDAY", is_available: true, from_time: "08:00", till_time: "17:00", deleted_at: null },
  { day: "THURSDAY", is_available: true, from_time: "08:00", till_time: "17:00", deleted_at: null },
  { day: "FRIDAY", is_available: true, from_time: "08:00", till_time: "16:00", deleted_at: null },
];

// ============= Mock Entity Builders =============

interface MockStudentOptions {
  id?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
}

/**
 * Create a mock student object
 */
export function createMockStudent(options: MockStudentOptions = {}): {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
} {
  return {
    id: options.id ?? mockId("student"),
    first_name: options.first_name ?? "Max",
    last_name: options.last_name ?? "Mustermann",
    email: options.email ?? "max@example.com",
  };
}

interface MockInstructorOptions {
  id?: string;
  first_name?: string;
  last_name?: string;
  availability?: typeof defaultMondayAvailability;
}

/**
 * Create a mock instructor object
 */
export function createMockInstructor(options: MockInstructorOptions = {}): {
  id: string;
  first_name: string;
  last_name: string;
  availability: typeof defaultMondayAvailability;
} {
  return {
    id: options.id ?? mockId("instructor"),
    first_name: options.first_name ?? "Hans",
    last_name: options.last_name ?? "Fahrer",
    availability: options.availability ?? defaultMondayAvailability,
  };
}

interface MockAppointmentOptions {
  id?: string;
  instructor_id?: string;
  student_id?: string;
  start: Date;
  end: Date;
  type?: string;
  student?: MockStudentOptions;
}

/**
 * Create a mock training appointment
 */
export function createMockAppointment(options: MockAppointmentOptions): {
  id: string;
  instructor_id: string;
  student_id: string;
  start: Date;
  end: Date;
  type: string;
  student: ReturnType<typeof createMockStudent>;
} {
  return {
    id: options.id ?? mockId("appointment"),
    instructor_id: options.instructor_id ?? DEFAULT_INSTRUCTOR_ID,
    student_id: options.student_id ?? DEFAULT_STUDENT_ID,
    start: options.start,
    end: options.end,
    type: options.type ?? "NORMAL",
    student: createMockStudent(options.student),
  };
}

interface MockBookingRequestOptions {
  id?: string;
  instructor_id?: string;
  student_id?: string;
  class_id?: string;
  requested_start: Date;
  requested_end: Date;
  status?: string;
  lesson_type?: string;
  price?: number;
  initiated_by?: "STUDENT" | "INSTRUCTOR";
  student?: MockStudentOptions;
}

/**
 * Create a mock booking request
 */
export function createMockBookingRequest(options: MockBookingRequestOptions): {
  id: string;
  instructor_id: string;
  student_id: string;
  class_id: string;
  requested_start: Date;
  requested_end: Date;
  status: string;
  lesson_type: string;
  price: ReturnType<typeof mockDecimal>;
  initiated_by: "STUDENT" | "INSTRUCTOR";
  student: ReturnType<typeof createMockStudent>;
} {
  return {
    id: options.id ?? mockId("request"),
    instructor_id: options.instructor_id ?? DEFAULT_INSTRUCTOR_ID,
    student_id: options.student_id ?? DEFAULT_STUDENT_ID,
    class_id: options.class_id ?? DEFAULT_CLASS_ID,
    requested_start: options.requested_start,
    requested_end: options.requested_end,
    status: options.status ?? "PENDING",
    lesson_type: options.lesson_type ?? "NORMAL",
    price: mockDecimal(options.price ?? 50),
    initiated_by: options.initiated_by ?? "STUDENT",
    student: createMockStudent(options.student),
  };
}

interface MockOverrideOptions {
  id?: string;
  instructor_id?: string;
  date: Date;
  type: "BLOCK" | "ADDITION";
  block_reason?: string | null;
  reason?: string | null;
  from_time?: string | null;
  till_time?: string | null;
}

/**
 * Create a mock availability override
 */
export function createMockOverride(options: MockOverrideOptions): {
  id: string;
  instructor_id: string;
  date: Date;
  type: "BLOCK" | "ADDITION";
  block_reason: string | null;
  reason: string | null;
  from_time: string | null;
  till_time: string | null;
} {
  return {
    id: options.id ?? mockId("override"),
    instructor_id: options.instructor_id ?? DEFAULT_INSTRUCTOR_ID,
    date: options.date,
    type: options.type,
    block_reason: options.block_reason ?? null,
    reason: options.reason ?? null,
    from_time: options.from_time ?? null,
    till_time: options.till_time ?? null,
  };
}

// ============= Lesson Type Constants =============

export const LESSON_TYPES = {
  NORMAL: "NORMAL",
  THEORY: "THEORY",
  SIMULATOR: "SIMULATOR",
  HIGHWAY: "HIGHWAY",
  OVERLAND: "OVERLAND",
  NIGHT: "NIGHT",
  SPECIAL: "SPECIAL",
  EXAM: "EXAM",
} as const;

/**
 * Lesson types that require a vehicle
 */
export const VEHICLE_REQUIRED_LESSON_TYPES = [
  LESSON_TYPES.NORMAL,
  LESSON_TYPES.HIGHWAY,
  LESSON_TYPES.OVERLAND,
  LESSON_TYPES.NIGHT,
  LESSON_TYPES.SPECIAL,
  LESSON_TYPES.EXAM,
];

/**
 * Lesson types that do not require a vehicle
 */
export const NO_VEHICLE_LESSON_TYPES = [LESSON_TYPES.THEORY, LESSON_TYPES.SIMULATOR];

// ============= Block Reason Constants =============

export const BLOCK_REASONS = {
  VACATION: "VACATION",
  SICK_LEAVE: "SICK_LEAVE",
  PERSONAL_DAY: "PERSONAL_DAY",
  TRAINING: "TRAINING",
  PUBLIC_HOLIDAY: "PUBLIC_HOLIDAY",
  LUNCH_BREAK: "LUNCH_BREAK",
  APPOINTMENT: "APPOINTMENT",
  BREAK: "BREAK",
  LATE_START: "LATE_START",
  EARLY_FINISH: "EARLY_FINISH",
  VEHICLE_UNAVAILABLE: "VEHICLE_UNAVAILABLE",
  THEORY_ONLY: "THEORY_ONLY",
  OTHER: "OTHER",
} as const;

export const FULL_DAY_BLOCK_REASONS = [
  BLOCK_REASONS.VACATION,
  BLOCK_REASONS.SICK_LEAVE,
  BLOCK_REASONS.PERSONAL_DAY,
  BLOCK_REASONS.TRAINING,
  BLOCK_REASONS.PUBLIC_HOLIDAY,
  BLOCK_REASONS.OTHER,
];

export const TIME_SLOT_BLOCK_REASONS = [
  BLOCK_REASONS.LUNCH_BREAK,
  BLOCK_REASONS.APPOINTMENT,
  BLOCK_REASONS.BREAK,
];

export const SCHEDULE_ADJUSTMENT_REASONS = [BLOCK_REASONS.LATE_START, BLOCK_REASONS.EARLY_FINISH];

export const LESSON_RESTRICTION_REASONS = [
  BLOCK_REASONS.VEHICLE_UNAVAILABLE,
  BLOCK_REASONS.THEORY_ONLY,
];
