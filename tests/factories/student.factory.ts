/**
 * Student Factory
 * Factory functions for creating student test data
 */

/**
 * Student status types
 */
export type StudentStatus = "ACTIVE" | "INACTIVE" | "GRADUATED" | "SUSPENDED" | "WITHDRAWN";

/**
 * Student data interface
 */
export interface StudentData {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  date_of_birth?: Date;
  address?: string;
  city?: string;
  zip_code?: string;
  status: StudentStatus;
  fahrschule_id: string;
  account_id?: string;
  created_at: Date;
  updated_at: Date;
}

/**
 * Student creation data (for API requests)
 */
export interface CreateStudentData {
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  date_of_birth?: string;
  address?: string;
  city?: string;
  zip_code?: string;
}

/**
 * Create student test data
 */
export const createStudentData = (overrides: Partial<StudentData> = {}): StudentData => {
  const now = new Date();
  const uniqueId = Date.now();

  return {
    id: `student-${uniqueId}`,
    first_name: "Test",
    last_name: "Student",
    email: `student-${uniqueId}@example.com`,
    phone: "+49123456789",
    date_of_birth: new Date("2000-01-15"),
    address: "Teststraße 123",
    city: "Berlin",
    zip_code: "10115",
    status: "ACTIVE",
    fahrschule_id: "test-fahrschule-id",
    created_at: now,
    updated_at: now,
    ...overrides,
  };
};

/**
 * Create student request data (for POST requests)
 */
export const createStudentRequestData = (
  overrides: Partial<CreateStudentData> = {}
): CreateStudentData => ({
  first_name: "Test",
  last_name: "Student",
  email: `student-${Date.now()}@example.com`,
  phone: "+49123456789",
  date_of_birth: "2000-01-15",
  address: "Teststraße 123",
  city: "Berlin",
  zip_code: "10115",
  ...overrides,
});

/**
 * Create multiple students
 */
export const createStudentList = (
  count: number,
  baseOverrides: Partial<StudentData> = {}
): StudentData[] => {
  return Array.from({ length: count }, (_, index) =>
    createStudentData({
      id: `student-${index + 1}`,
      email: `student${index + 1}@example.com`,
      first_name: `Student${index + 1}`,
      ...baseOverrides,
    })
  );
};

/**
 * Create student with specific status
 */
export const createStudentWithStatus = (
  status: StudentStatus,
  overrides: Partial<StudentData> = {}
): StudentData => {
  return createStudentData({
    status,
    ...overrides,
  });
};

/**
 * Student booking info (returned by /booking-requests/student-info)
 */
export interface StudentBookingInfo {
  student_id: string;
  available_classes: Array<{
    id: string;
    name: string;
    license_type: string;
  }>;
  can_book: boolean;
  booking_restrictions?: string[];
  balance: number;
  required_lessons: {
    normal: number;
    special: number;
    night: number;
    highway: number;
    overland: number;
  };
  completed_lessons: {
    normal: number;
    special: number;
    night: number;
    highway: number;
    overland: number;
  };
}

/**
 * Create student booking info
 */
export const createStudentBookingInfo = (
  overrides: Partial<StudentBookingInfo> = {}
): StudentBookingInfo => ({
  student_id: "test-student-id",
  available_classes: [
    { id: "class-b", name: "Klasse B", license_type: "B" },
    { id: "class-a", name: "Klasse A", license_type: "A" },
  ],
  can_book: true,
  booking_restrictions: [],
  balance: 500,
  required_lessons: {
    normal: 20,
    special: 5,
    night: 3,
    highway: 4,
    overland: 5,
  },
  completed_lessons: {
    normal: 10,
    special: 2,
    night: 1,
    highway: 2,
    overland: 2,
  },
  ...overrides,
});
