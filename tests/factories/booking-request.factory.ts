/**
 * Booking Request Factory
 * Factory functions for creating booking request test data
 */

/**
 * Booking request status types
 */
export type BookingRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "EXPIRED"
  | "RESCHEDULED";

/**
 * Lesson types
 */
export type LessonType =
  | "NORMAL"
  | "UEBERLANDFAHRT"
  | "AUTOBAHNFAHRT"
  | "NACHTFAHRT"
  | "SONDERFAHRT"
  | "PRUEFUNG"
  | "THEORIE"
  | "SIMULATOR";

/**
 * Booking request creation data
 */
export interface CreateBookingRequestData {
  student_id: string;
  instructor_id: string;
  class_id: string;
  lesson_type: LessonType;
  requested_start: Date;
  requested_end: Date;
  duration_minutes?: number;
  price: number;
  notes?: string;
  vehicle_id?: string;
}

/**
 * Full booking request data (with ID and status)
 */
export interface BookingRequestData extends CreateBookingRequestData {
  id: string;
  status: BookingRequestStatus;
  fahrschule_id: string;
  created_at: Date;
  updated_at: Date;
  approved_at?: Date;
  rejected_at?: Date;
  cancelled_at?: Date;
  rejection_reason?: string;
  cancellation_reason?: string;
}

/**
 * Create test booking request data for creating a new booking
 */
export const createBookingRequestData = (
  overrides: Partial<CreateBookingRequestData> = {}
): CreateBookingRequestData => {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);

  const endTime = new Date(tomorrow);
  endTime.setMinutes(endTime.getMinutes() + 45);

  return {
    student_id: "test-student-id",
    instructor_id: "test-instructor-id",
    class_id: "test-class-id",
    lesson_type: "NORMAL",
    requested_start: tomorrow,
    requested_end: endTime,
    duration_minutes: 45,
    price: 50,
    notes: "",
    ...overrides,
  };
};

/**
 * Create full booking request test data (as returned from API)
 */
export const createBookingRequestResponse = (
  overrides: Partial<BookingRequestData> = {}
): BookingRequestData => {
  const createData = createBookingRequestData(overrides);
  const now = new Date();

  return {
    id: `booking-request-${Date.now()}`,
    ...createData,
    status: "PENDING",
    fahrschule_id: "test-fahrschule-id",
    created_at: now,
    updated_at: now,
    ...overrides,
  };
};

/**
 * Create multiple booking requests for list tests
 */
export const createBookingRequestList = (
  count: number,
  baseOverrides: Partial<BookingRequestData> = {}
): BookingRequestData[] => {
  return Array.from({ length: count }, (_, index) =>
    createBookingRequestResponse({
      id: `booking-request-${index + 1}`,
      ...baseOverrides,
    })
  );
};

/**
 * Create booking request with specific status
 */
export const createBookingRequestWithStatus = (
  status: BookingRequestStatus,
  overrides: Partial<BookingRequestData> = {}
): BookingRequestData => {
  const statusFields: Partial<BookingRequestData> = {};

  switch (status) {
    case "APPROVED":
      statusFields.approved_at = new Date();
      break;
    case "REJECTED":
      statusFields.rejected_at = new Date();
      statusFields.rejection_reason = "Test rejection reason";
      break;
    case "CANCELLED":
      statusFields.cancelled_at = new Date();
      statusFields.cancellation_reason = "Test cancellation reason";
      break;
  }

  return createBookingRequestResponse({
    status,
    ...statusFields,
    ...overrides,
  });
};

/**
 * Reschedule request data
 */
export interface RescheduleRequestData {
  original_appointment_id: string;
  new_start: Date;
  new_end: Date;
  reason: string;
}

/**
 * Create reschedule request data
 */
export const createRescheduleRequestData = (
  overrides: Partial<RescheduleRequestData> = {}
): RescheduleRequestData => {
  const now = new Date();
  const newStart = new Date(now);
  newStart.setDate(newStart.getDate() + 3);
  newStart.setHours(14, 0, 0, 0);

  const newEnd = new Date(newStart);
  newEnd.setMinutes(newEnd.getMinutes() + 45);

  return {
    original_appointment_id: "test-appointment-id",
    new_start: newStart,
    new_end: newEnd,
    reason: "Schedule conflict",
    ...overrides,
  };
};

/**
 * Admin appointment request data
 */
export interface AdminAppointmentRequestData {
  student_id: string;
  instructor_id: string;
  class_id: string;
  lesson_type: LessonType;
  start_time: Date;
  end_time: Date;
  price: number;
  notes?: string;
}

/**
 * Create admin appointment request data
 */
export const createAdminAppointmentRequestData = (
  overrides: Partial<AdminAppointmentRequestData> = {}
): AdminAppointmentRequestData => {
  const now = new Date();
  const startTime = new Date(now);
  startTime.setDate(startTime.getDate() + 2);
  startTime.setHours(11, 0, 0, 0);

  const endTime = new Date(startTime);
  endTime.setMinutes(endTime.getMinutes() + 45);

  return {
    student_id: "test-student-id",
    instructor_id: "test-instructor-id",
    class_id: "test-class-id",
    lesson_type: "NORMAL",
    start_time: startTime,
    end_time: endTime,
    price: 50,
    notes: "Admin-created appointment",
    ...overrides,
  };
};

/**
 * Calculate price request data
 */
export interface CalculatePriceRequestData {
  class_id: string;
  lesson_type: LessonType;
  duration_minutes?: number;
  instructor_id?: string;
}

/**
 * Create calculate price request data
 */
export const createCalculatePriceRequestData = (
  overrides: Partial<CalculatePriceRequestData> = {}
): CalculatePriceRequestData => ({
  class_id: "test-class-id",
  lesson_type: "NORMAL",
  duration_minutes: 45,
  ...overrides,
});
