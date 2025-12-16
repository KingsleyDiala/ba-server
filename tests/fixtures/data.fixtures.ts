/**
 * Test Fixtures
 * Static test data and mock objects for consistent testing
 */

export const testUsers = {
  admin: {
    id: "admin-user-id",
    email: "admin@example.com",
    firstName: "Admin",
    lastName: "User",
    role: "admin",
    accountId: "admin-account-id",
    isActive: true,
    createdAt: new Date("2023-01-01"),
    updatedAt: new Date("2023-01-01"),
  },
  instructor: {
    id: "instructor-user-id",
    email: "instructor@example.com",
    firstName: "Instructor",
    lastName: "User",
    role: "instructor",
    accountId: "instructor-account-id",
    isActive: true,
    createdAt: new Date("2023-01-01"),
    updatedAt: new Date("2023-01-01"),
  },
  student: {
    id: "student-user-id",
    email: "student@example.com",
    firstName: "Student",
    lastName: "User",
    role: "student",
    accountId: "student-account-id",
    isActive: true,
    createdAt: new Date("2023-01-01"),
    updatedAt: new Date("2023-01-01"),
  },
  regularUser: {
    id: "regular-user-id",
    email: "user@example.com",
    firstName: "Regular",
    lastName: "User",
    role: "user",
    accountId: "regular-account-id",
    isActive: true,
    createdAt: new Date("2023-01-01"),
    updatedAt: new Date("2023-01-01"),
  },
  inactiveUser: {
    id: "inactive-user-id",
    email: "inactive@example.com",
    firstName: "Inactive",
    lastName: "User",
    role: "user",
    accountId: "inactive-account-id",
    isActive: false,
    createdAt: new Date("2023-01-01"),
    updatedAt: new Date("2023-01-01"),
  },
} as const;

export const testAccounts = {
  adminAccount: {
    id: "admin-account-id",
    name: "Admin Account",
    email: "admin@example.com",
    type: "admin",
    isActive: true,
    createdAt: new Date("2023-01-01"),
    updatedAt: new Date("2023-01-01"),
  },
  fahrschuleAccount: {
    id: "fahrschule-account-id",
    name: "Test Fahrschule",
    email: "fahrschule@example.com",
    type: "fahrschule",
    isActive: true,
    createdAt: new Date("2023-01-01"),
    updatedAt: new Date("2023-01-01"),
  },
  regularAccount: {
    id: "regular-account-id",
    name: "Regular Account",
    email: "regular@example.com",
    type: "user",
    isActive: true,
    createdAt: new Date("2023-01-01"),
    updatedAt: new Date("2023-01-01"),
  },
} as const;

export const testCourses = {
  theoryCourse: {
    id: "theory-course-id",
    title: "Theory Course",
    description: "Basic theory course",
    type: "THEORY",
    startDate: new Date("2024-01-01"),
    endDate: new Date("2024-01-31"),
    maxParticipants: 20,
    currentParticipants: 10,
    price: 299.99,
    status: "active",
    instructorId: "instructor-user-id",
    branchId: "branch-id",
    createdAt: new Date("2023-12-01"),
    updatedAt: new Date("2023-12-01"),
  },
  practicalCourse: {
    id: "practical-course-id",
    title: "Practical Course",
    description: "Driving practice course",
    type: "PRACTICAL",
    startDate: new Date("2024-02-01"),
    endDate: new Date("2024-02-28"),
    maxParticipants: 5,
    currentParticipants: 3,
    price: 1299.99,
    status: "active",
    instructorId: "instructor-user-id",
    branchId: "branch-id",
    createdAt: new Date("2023-12-01"),
    updatedAt: new Date("2023-12-01"),
  },
  expiredCourse: {
    id: "expired-course-id",
    title: "Expired Course",
    description: "Course that has expired",
    type: "THEORY",
    startDate: new Date("2023-01-01"),
    endDate: new Date("2023-01-31"),
    maxParticipants: 20,
    currentParticipants: 15,
    price: 299.99,
    status: "completed",
    instructorId: "instructor-user-id",
    branchId: "branch-id",
    createdAt: new Date("2022-12-01"),
    updatedAt: new Date("2023-02-01"),
  },
} as const;

export const testApiResponses = {
  success: {
    status: "success",
    message: "Operation completed successfully",
    data: null,
  },
  error: {
    status: "error",
    message: "An error occurred",
    error: {
      code: "GENERIC_ERROR",
      details: "Error details here",
    },
  },
  validationError: {
    status: "error",
    message: "Validation failed",
    error: {
      code: "VALIDATION_ERROR",
      details: "Invalid input data",
      fields: ["email", "password"],
    },
  },
  unauthorized: {
    status: "error",
    message: "Unauthorized access",
    error: {
      code: "UNAUTHORIZED",
      details: "Invalid credentials",
    },
  },
  forbidden: {
    status: "error",
    message: "Access forbidden",
    error: {
      code: "FORBIDDEN",
      details: "Insufficient permissions",
    },
  },
  notFound: {
    status: "error",
    message: "Resource not found",
    error: {
      code: "NOT_FOUND",
      details: "The requested resource was not found",
    },
  },
} as const;

export const testEnvironmentConfig = {
  development: {
    NODE_ENV: "test",
    PORT: "3001",
    DATABASE_URL: "postgresql://test:test@localhost:5432/test_db",
    JWT_SECRET: "test-jwt-secret",
    SENDGRID_API_KEY: "test-sendgrid-key",
    REDIS_URL: "redis://localhost:6379",
  },
  production: {
    NODE_ENV: "production",
    PORT: "8080",
    DATABASE_URL: "postgresql://prod:prod@db.example.com:5432/prod_db",
    JWT_SECRET: "production-jwt-secret",
    SENDGRID_API_KEY: "production-sendgrid-key",
    REDIS_URL: "redis://cache.example.com:6379",
  },
} as const;

export const testValidationErrors = {
  invalidEmail: {
    field: "email",
    message: "Invalid email format",
    value: "invalid-email",
  },
  missingField: {
    field: "firstName",
    message: "First name is required",
    value: undefined,
  },
  passwordTooShort: {
    field: "password",
    message: "Password must be at least 8 characters",
    value: "123",
  },
  dateInPast: {
    field: "startDate",
    message: "Start date cannot be in the past",
    value: "2020-01-01",
  },
} as const;
