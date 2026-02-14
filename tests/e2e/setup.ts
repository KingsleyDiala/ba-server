/**
 * E2E Test Setup and Utilities
 * Provides database setup with per-suite schema isolation for parallel test execution
 */

import { PrismaClient } from "@prisma/client";
import request from "supertest";
import type { Express } from "express";
import { flushPendingAuditWrites } from "@/middleware/auditLogMiddleware.js";
import path from "path";

/** Delay after TRUNCATE to allow database to settle and prevent race conditions */
const POST_TRUNCATE_SETTLE_MS = 10;

/** Base delay for exponential backoff on retry (multiplied by attempt number) */
const RETRY_BASE_DELAY_MS = 50;

// Test database connection string (base URL without schema)
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  "postgresql://test_user:test_password@localhost:5433/babm_test";

// Track active schemas for cleanup
const activeSchemas = new Set<string>();

// Schema name validation pattern: must start with "test_" followed by 1-50 alphanumeric/underscore chars
const VALID_SCHEMA_PATTERN = /^test_[a-z0-9_]{1,50}$/;

/**
 * Validate schema name to prevent SQL injection
 * Schema names must match pattern: test_[a-z0-9_]{1,50}
 */
function validateSchemaName(schemaName: string): void {
  if (!VALID_SCHEMA_PATTERN.test(schemaName)) {
    throw new Error(
      `Invalid schema name: "${schemaName}". Schema names must match pattern: ^test_[a-z0-9_]{1,50}$`
    );
  }
}

// Global Prisma client for schema management (uses public schema)
let managementPrisma: PrismaClient | null = null;

/**
 * Get or create the management Prisma client
 */
function getManagementPrisma(): PrismaClient {
  if (!managementPrisma) {
    managementPrisma = new PrismaClient({
      datasources: {
        db: {
          url: TEST_DATABASE_URL,
        },
      },
    });
  }
  return managementPrisma;
}

/**
 * Generate a unique schema name for a test suite
 * Uses the test file name to create a deterministic, unique schema
 */
export function generateSchemaName(testFilePath: string): string {
  const fileName = path.basename(testFilePath, ".e2e.test.ts");
  // Sanitize to valid PostgreSQL identifier (lowercase, underscores, max 63 chars)
  const sanitized = fileName.toLowerCase().replace(/[^a-z0-9]/g, "_").slice(0, 50);
  return `test_${sanitized}`;
}

/**
 * Create a Prisma client connected to a specific schema
 */
export function createSchemaClient(schemaName: string): PrismaClient {
  const urlWithSchema = `${TEST_DATABASE_URL}?schema=${schemaName}`;
  return new PrismaClient({
    datasources: {
      db: {
        url: urlWithSchema,
      },
    },
  });
}

/**
 * Create an isolated schema for a test suite and copy the table structure
 */
export async function createIsolatedSchema(schemaName: string): Promise<PrismaClient> {
  // Validate schema name to prevent SQL injection
  validateSchemaName(schemaName);

  const mgmt = getManagementPrisma();

  try {
    // Drop schema if it exists (clean slate)
    await mgmt.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);

    // Create new schema
    await mgmt.$executeRawUnsafe(`CREATE SCHEMA "${schemaName}"`);

    // Copy all tables from public schema to the new schema
    // This copies structure only, not data
    const tables = await mgmt.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public'
      AND tablename NOT LIKE '_prisma%'
    `;

    for (const { tablename } of tables) {
      await mgmt.$executeRawUnsafe(
        `CREATE TABLE "${schemaName}"."${tablename}" (LIKE public."${tablename}" INCLUDING ALL)`
      );
    }

    // Copy sequences
    const sequences = await mgmt.$queryRaw<{ relname: string }[]>`
      SELECT c.relname FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind = 'S' AND n.nspname = 'public'
    `;

    for (const { relname } of sequences) {
      try {
        await mgmt.$executeRawUnsafe(
          `CREATE SEQUENCE IF NOT EXISTS "${schemaName}"."${relname}"`
        );
      } catch {
        // Sequence may already exist, ignore
      }
    }

    // Copy enum types
    const enums = await mgmt.$queryRaw<{ typname: string; enumlabel: string }[]>`
      SELECT t.typname, e.enumlabel
      FROM pg_type t
      JOIN pg_enum e ON t.oid = e.enumtypid
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public'
      ORDER BY t.typname, e.enumsortorder
    `;

    // Group enum values by type
    const enumTypes = new Map<string, string[]>();
    for (const { typname, enumlabel } of enums) {
      if (!enumTypes.has(typname)) {
        enumTypes.set(typname, []);
      }
      enumTypes.get(typname)!.push(enumlabel);
    }

    // Create enums in the new schema
    for (const [typname, labels] of enumTypes) {
      try {
        // Escape single quotes in enum labels to prevent SQL injection
        const labelsSql = labels.map(l => `'${l.replace(/'/g, "''")}'`).join(", ");
        await mgmt.$executeRawUnsafe(
          `CREATE TYPE "${schemaName}"."${typname}" AS ENUM (${labelsSql})`
        );
      } catch {
        // Type may already exist, ignore
      }
    }

    activeSchemas.add(schemaName);

    // Create and return a Prisma client for this schema
    const client = createSchemaClient(schemaName);
    await client.$connect();

    return client;
  } catch (error) {
    console.error(`Failed to create isolated schema ${schemaName}:`, error);
    throw error;
  }
}

/**
 * Drop an isolated schema and all its data
 */
export async function dropIsolatedSchema(schemaName: string): Promise<void> {
  // Validate schema name to prevent SQL injection
  validateSchemaName(schemaName);

  const mgmt = getManagementPrisma();

  try {
    await mgmt.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    activeSchemas.delete(schemaName);
  } catch (error) {
    console.error(`Failed to drop schema ${schemaName}:`, error);
  }
}

/**
 * Clean all data in a schema without dropping it
 */
export async function cleanSchema(client: PrismaClient, schemaName: string): Promise<void> {
  // Validate schema name to prevent SQL injection
  validateSchemaName(schemaName);

  await flushPendingAuditWrites();

  const TRUNCATE_SCHEMA_SQL = `
    DO $$
    DECLARE
      table_list TEXT;
    BEGIN
      SELECT string_agg('"${schemaName}"."' || tablename || '"', ', ')
      INTO table_list
      FROM pg_tables
      WHERE schemaname = '${schemaName}'
        AND tablename NOT LIKE '_prisma%';

      IF table_list IS NOT NULL THEN
        EXECUTE 'TRUNCATE TABLE ' || table_list || ' CASCADE';
      END IF;
    END $$;
  `;

  await client.$executeRawUnsafe(TRUNCATE_SCHEMA_SQL);
}

/**
 * Cleanup all test schemas (call at end of test run)
 */
export async function cleanupAllSchemas(): Promise<void> {
  const mgmt = getManagementPrisma();

  for (const schemaName of activeSchemas) {
    try {
      // Validate schema name to prevent SQL injection
      validateSchemaName(schemaName);
      await mgmt.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    } catch (error) {
      console.error(`Failed to drop schema ${schemaName}:`, error);
    }
  }

  activeSchemas.clear();

  if (managementPrisma) {
    await managementPrisma.$disconnect();
    managementPrisma = null;
  }
}

// ============================================================================
// LEGACY SUPPORT - For tests that haven't been migrated yet
// ============================================================================

// Prisma client for direct database access in tests (uses public schema)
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
 */
export async function isDatabaseAvailable(): Promise<boolean> {
  if (databaseAvailable !== null) {
    return databaseAvailable;
  }

  try {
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
 */
export async function skipIfNoDatabaseConnection(): Promise<void> {
  const available = await isDatabaseAvailable();
  if (!available) {
    throw new Error("SKIP_TEST: Database not available");
  }
}

/**
 * Setup test database (legacy - uses public schema)
 */
export async function setupTestDatabase(): Promise<void> {
  const available = await isDatabaseAvailable();
  if (!available) {
    throw new Error("SKIP_TEST: Database not available at " + TEST_DATABASE_URL);
  }

  try {
    await testPrisma.$connect();
    await cleanDatabase();
    console.log("Test database setup complete");
  } catch (error) {
    console.error("Failed to setup test database:", error);
    throw error;
  }
}

/**
 * SQL to truncate ALL public tables
 */
const TRUNCATE_ALL_SQL = `
  DO $$
  DECLARE
    table_list TEXT;
  BEGIN
    SELECT string_agg('"' || tablename || '"', ', ')
    INTO table_list
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename NOT LIKE '_prisma%';

    IF table_list IS NOT NULL THEN
      EXECUTE 'TRUNCATE TABLE ' || table_list || ' CASCADE';
    END IF;
  END $$;
`;

/**
 * Clean database with retry logic for handling transient lock/connection issues
 */
export async function cleanDatabase(maxRetries = 3): Promise<void> {
  // Wait for any pending async operations to complete
  await flushPendingAuditWrites();

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await testPrisma.$executeRawUnsafe(TRUNCATE_ALL_SQL);
      // Small delay after truncate to let the database fully settle
      // This helps prevent "table does not exist" errors from concurrent operations
      await new Promise(resolve => setTimeout(resolve, POST_TRUNCATE_SETTLE_MS));
      return; // Success
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const isRetryable =
        errorMessage.includes("deadlock") ||
        errorMessage.includes("lock") ||
        errorMessage.includes("connection") ||
        errorMessage.includes("timeout") ||
        errorMessage.includes("does not exist");

      if (isRetryable && attempt < maxRetries) {
        // Wait with exponential backoff before retrying
        await new Promise(resolve => setTimeout(resolve, RETRY_BASE_DELAY_MS * attempt));
        // Reconnect the client
        try {
          await testPrisma.$disconnect();
          await testPrisma.$connect();
        } catch {
          // Ignore reconnection errors, will retry anyway
        }
        continue;
      }
      throw error;
    }
  }
}

/**
 * Teardown test database
 */
export async function teardownTestDatabase(): Promise<void> {
  // No-op for legacy support
}

// ============================================================================
// TEST HELPERS
// ============================================================================

export interface TestUser {
  id: string;
  email: string;
  password: string;
  accessToken: string;
  refreshToken: string;
  entityId?: string;
  entityType?: "STUDENT" | "INSTRUCTOR" | "USER";
}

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
