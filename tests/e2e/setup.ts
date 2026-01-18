/**
 * E2E Test Setup and Utilities
 * Provides database setup, authentication helpers, and test data management
 */

import { PrismaClient } from "@prisma/client";
import request from "supertest";
import type { Express } from "express";

// Test database connection string
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  "postgresql://test_user:test_password@localhost:5432/test_db";

// Prisma client for direct database access in tests
export const testPrisma = new PrismaClient({
  datasources: {
    db: {
      url: TEST_DATABASE_URL,
    },
  },
});

// Track if database is available
let databaseAvailable: boolean | null = null;

/**
 * Check if the test database is available
 * Returns true if connection succeeds and we can run queries, false otherwise
 */
export async function isDatabaseAvailable(): Promise<boolean> {
  if (databaseAvailable !== null) {
    return databaseAvailable;
  }

  // Skip E2E tests in CI environment without proper database setup
  // CI sets TEST_DATABASE_URL but DATABASE_URL/REMOTE_DATABASE_URL are empty
  // which causes the Express app's Prisma client to fail
  if (process.env.CI === "true" && !process.env.DATABASE_URL && !process.env.REMOTE_DATABASE_URL) {
    console.log("⚠️  CI environment detected without DATABASE_URL - E2E tests will be skipped");
    databaseAvailable = false;
    return false;
  }

  try {
    // Actually run a query to verify database is accessible
    // $connect() is lazy and doesn't guarantee the database exists
    await testPrisma.$queryRaw`SELECT 1`;
    databaseAvailable = true;
    return true;
  } catch (error) {
    console.log("⚠️  Test database not available - E2E tests will be skipped");
    console.log("    Connection error:", (error as Error).message);
    databaseAvailable = false;
    return false;
  }
}

/**
 * Skip test if database is not available
 * Use in beforeAll: await skipIfNoDatabaseConnection();
 */
export async function skipIfNoDatabaseConnection(): Promise<void> {
  const available = await isDatabaseAvailable();
  if (!available) {
    throw new Error("SKIP_TEST: Database not available");
  }
}

/**
 * Setup test database - run migrations and seed initial data
 */
export async function setupTestDatabase(): Promise<void> {
  // Check if database is available first
  const available = await isDatabaseAvailable();
  if (!available) {
    throw new Error("SKIP_TEST: Database not available at " + TEST_DATABASE_URL);
  }

  try {
    // Connect to database
    await testPrisma.$connect();

    // Clean existing data (in reverse order of dependencies)
    await cleanDatabase();

    console.log("Test database setup complete");
  } catch (error) {
    console.error("Failed to setup test database:", error);
    throw error;
  }
}

/**
 * Clean database - remove all test data
 */
export async function cleanDatabase(): Promise<void> {
  // Delete in order of dependencies (children first)
  const tablesToClean = [
    "CreditTransaction",
    "Payment",
    "TrainingInvoiceLine",
    "TrainingInvoice",
    "BookingRequest",
    "LessonOffer",
    "TrainingAppointment",
    "Lesson",
    "StudentClass",
    "DrivingInstructorVehicle",
    "DrivingInstructorStudent",
    "InstructorAvailabilityOverride",
    "InstructorAvailabilityTime",
    "InstructorAvailabilityDay",
    "InstructorBookingSettings",
    "Student",
    "DrivingInstructor",
    "Vehicle",
    "AccountRole",
    "Session",
    "LoginLog",
    "AuditLog",
    "Notification",
    "Account",
    "User",
    "LessonTemplate",
    "Class",
    "Branch",
    "Role",
    "Permission",
  ];

  for (const table of tablesToClean) {
    try {
      await (testPrisma as any)[table.charAt(0).toLowerCase() + table.slice(1)].deleteMany({});
    } catch (error) {
      // Table might not exist or be empty
    }
  }
}

/**
 * Teardown test database - disconnect
 */
export async function teardownTestDatabase(): Promise<void> {
  await testPrisma.$disconnect();
}

/**
 * Test user credentials and tokens
 */
export interface TestUser {
  id: string;
  email: string;
  password: string;
  accessToken: string;
  refreshToken: string;
  entityId?: string;
  entityType?: "STUDENT" | "INSTRUCTOR" | "USER";
}

/**
 * Create a test user and get authentication tokens
 */
export async function createTestUser(
  app: Express,
  userData: {
    email: string;
    password: string;
    first_name: string;
    last_name: string;
    entityType?: "STUDENT" | "INSTRUCTOR" | "USER";
    roles?: string[];
  }
): Promise<TestUser> {
  // Create account
  const registerResponse = await request(app)
    .post("/api/v1/accounts/register")
    .send({
      email: userData.email,
      password: userData.password,
      first_name: userData.first_name,
      last_name: userData.last_name,
      entity_type: userData.entityType || "USER",
    });

  if (registerResponse.status !== 201) {
    throw new Error(`Failed to create test user: ${JSON.stringify(registerResponse.body)}`);
  }

  // Login to get tokens
  const loginResponse = await request(app)
    .post("/api/v1/accounts/login")
    .send({
      email: userData.email,
      password: userData.password,
    });

  if (loginResponse.status !== 200) {
    throw new Error(`Failed to login test user: ${JSON.stringify(loginResponse.body)}`);
  }

  return {
    id: registerResponse.body.data.id,
    email: userData.email,
    password: userData.password,
    accessToken: loginResponse.body.data.accessToken,
    refreshToken: loginResponse.body.data.refreshToken,
    entityId: registerResponse.body.data.entity_id,
    entityType: userData.entityType || "USER",
  };
}

/**
 * Create test student with full setup
 */
export async function createTestStudent(
  app: Express,
  accessToken: string,
  studentData: Partial<{
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    date_of_birth: string;
    address: string;
    city: string;
    postal_code: string;
  }>
): Promise<{ id: string; account_id: string }> {
  const response = await request(app)
    .post("/api/v1/fahrschule/students")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      first_name: studentData.first_name || "Test",
      last_name: studentData.last_name || "Student",
      email: studentData.email || `student-${Date.now()}@test.com`,
      phone: studentData.phone || "+49123456789",
      date_of_birth: studentData.date_of_birth || "2000-01-01",
      address: studentData.address || "Test Street 1",
      city: studentData.city || "Berlin",
      postal_code: studentData.postal_code || "10115",
    });

  if (response.status !== 201) {
    throw new Error(`Failed to create test student: ${JSON.stringify(response.body)}`);
  }

  return {
    id: response.body.data.id,
    account_id: response.body.data.account_id,
  };
}

/**
 * Create test instructor with full setup
 */
export async function createTestInstructor(
  app: Express,
  accessToken: string,
  instructorData: Partial<{
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    license_number: string;
  }>
): Promise<{ id: string; account_id: string }> {
  const response = await request(app)
    .post("/api/v1/fahrschule/instructors")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      first_name: instructorData.first_name || "Test",
      last_name: instructorData.last_name || "Instructor",
      email: instructorData.email || `instructor-${Date.now()}@test.com`,
      phone: instructorData.phone || "+49987654321",
      license_number: instructorData.license_number || "TEST-123",
    });

  if (response.status !== 201) {
    throw new Error(`Failed to create test instructor: ${JSON.stringify(response.body)}`);
  }

  return {
    id: response.body.data.id,
    account_id: response.body.data.account_id,
  };
}

/**
 * Create test invoice
 */
export async function createTestInvoice(
  app: Express,
  accessToken: string,
  invoiceData: {
    student_id: string;
    lines: Array<{ description: string; quantity: number; unit_price: number }>;
  }
): Promise<{ id: string; invoice_number: string; total: number }> {
  const response = await request(app)
    .post("/api/v1/fahrschule/invoices")
    .set("Authorization", `Bearer ${accessToken}`)
    .send(invoiceData);

  if (response.status !== 201) {
    throw new Error(`Failed to create test invoice: ${JSON.stringify(response.body)}`);
  }

  return {
    id: response.body.data.id,
    invoice_number: response.body.data.invoice_number,
    total: response.body.data.total,
  };
}

/**
 * Helper to make authenticated requests
 */
export function authenticatedRequest(app: Express, accessToken: string) {
  return {
    get: (url: string) => request(app).get(url).set("Authorization", `Bearer ${accessToken}`),
    post: (url: string) => request(app).post(url).set("Authorization", `Bearer ${accessToken}`),
    patch: (url: string) => request(app).patch(url).set("Authorization", `Bearer ${accessToken}`),
    put: (url: string) => request(app).put(url).set("Authorization", `Bearer ${accessToken}`),
    delete: (url: string) =>
      request(app).delete(url).set("Authorization", `Bearer ${accessToken}`),
  };
}

/**
 * Wait for a condition to be true
 */
export async function waitFor(
  condition: () => Promise<boolean>,
  timeout = 5000,
  interval = 100
): Promise<void> {
  const startTime = Date.now();

  while (Date.now() - startTime < timeout) {
    if (await condition()) {
      return;
    }
    await new Promise(resolve => setTimeout(resolve, interval));
  }

  throw new Error("Timeout waiting for condition");
}

/**
 * Generate random test data
 */
export const testDataGenerators = {
  email: () => `test-${Date.now()}-${Math.random().toString(36).slice(2)}@test.com`,
  phone: () => `+49${Math.floor(Math.random() * 9000000000) + 1000000000}`,
  uuid: () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  futureDate: (daysFromNow = 7) => {
    const date = new Date();
    date.setDate(date.getDate() + daysFromNow);
    return date.toISOString().split("T")[0];
  },
  pastDate: (daysAgo = 7) => {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return date.toISOString().split("T")[0];
  },
};
