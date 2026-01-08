/**
 * Instructor Factory
 * Factory functions for creating instructor test data
 */

/**
 * Instructor status types
 */
export type InstructorStatus = "ACTIVE" | "INACTIVE" | "ON_LEAVE";

/**
 * Instructor data interface
 */
export interface InstructorData {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  status: InstructorStatus;
  fahrschule_id: string;
  account_id?: string;
  license_classes: string[];
  hourly_rate?: number;
  created_at: Date;
  updated_at: Date;
}

/**
 * Create instructor test data
 */
export const createInstructorData = (overrides: Partial<InstructorData> = {}): InstructorData => {
  const now = new Date();
  const uniqueId = Date.now();

  return {
    id: `instructor-${uniqueId}`,
    first_name: "Test",
    last_name: "Instructor",
    email: `instructor-${uniqueId}@example.com`,
    phone: "+49987654321",
    status: "ACTIVE",
    fahrschule_id: "test-fahrschule-id",
    license_classes: ["B", "A", "A1"],
    hourly_rate: 50,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
};

/**
 * Create multiple instructors
 */
export const createInstructorList = (
  count: number,
  baseOverrides: Partial<InstructorData> = {}
): InstructorData[] => {
  return Array.from({ length: count }, (_, index) =>
    createInstructorData({
      id: `instructor-${index + 1}`,
      email: `instructor${index + 1}@example.com`,
      first_name: `Instructor${index + 1}`,
      ...baseOverrides,
    })
  );
};

/**
 * Instructor availability slot
 */
export interface AvailabilitySlot {
  id: string;
  instructor_id: string;
  start_time: Date;
  end_time: Date;
  is_available: boolean;
  recurring?: boolean;
  day_of_week?: number;
}

/**
 * Create availability slot
 */
export const createAvailabilitySlot = (
  overrides: Partial<AvailabilitySlot> = {}
): AvailabilitySlot => {
  const now = new Date();
  const startTime = new Date(now);
  startTime.setDate(startTime.getDate() + 1);
  startTime.setHours(9, 0, 0, 0);

  const endTime = new Date(startTime);
  endTime.setHours(17, 0, 0, 0);

  return {
    id: `slot-${Date.now()}`,
    instructor_id: "test-instructor-id",
    start_time: startTime,
    end_time: endTime,
    is_available: true,
    recurring: false,
    ...overrides,
  };
};

/**
 * Create instructor schedule for a week
 */
export const createWeeklySchedule = (
  instructorId: string,
  overrides: Partial<AvailabilitySlot> = {}
): AvailabilitySlot[] => {
  const slots: AvailabilitySlot[] = [];
  const now = new Date();

  for (let day = 1; day <= 5; day++) {
    // Monday to Friday
    const startTime = new Date(now);
    startTime.setDate(startTime.getDate() + day);
    startTime.setHours(9, 0, 0, 0);

    const endTime = new Date(startTime);
    endTime.setHours(17, 0, 0, 0);

    slots.push({
      id: `slot-${day}`,
      instructor_id: instructorId,
      start_time: startTime,
      end_time: endTime,
      is_available: true,
      day_of_week: day,
      ...overrides,
    });
  }

  return slots;
};
