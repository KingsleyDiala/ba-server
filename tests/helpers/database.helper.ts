/**
 * Database Test Helpers
 * Utilities for setting up and cleaning test databases
 */

import { Prisma, PrismaClient } from "@prisma/client";

let prisma: PrismaClient;

/**
 * Initialize test database connection
 */
export const setupTestDB = async (): Promise<PrismaClient> => {
  if (!prisma) {
    prisma = new PrismaClient({
      datasources: {
        db: {
          url: process.env.TEST_DATABASE_URL || process.env.DATABASE_URL,
        },
      },
    });
  }

  await prisma.$connect();
  return prisma;
};

/**
 * Clean up test database connection
 */
export const teardownTestDB = async (): Promise<void> => {
  if (prisma) {
    await prisma.$disconnect();
  }
};

/**
 * Clean all test data from database
 * WARNING: Only use in test environment
 */
export const cleanTestDB = async (): Promise<void> => {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("cleanTestDB should only be used in test environment");
  }

  const tablenames = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables WHERE schemaname='public'
  `;

  const tables = tablenames
    .map(({ tablename }) => tablename)
    .filter(name => name !== "_prisma_migrations")
    .map(name => `"public"."${name}"`)
    .join(", ");

  try {
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables} CASCADE;`);
  } catch (error) {
    console.log({ error });
  }
};

/**
 * Clean specific tables (faster than cleaning all)
 * Tables are cleaned in reverse dependency order
 */
export const cleanTestTables = async (tableNames: string[]): Promise<void> => {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("cleanTestTables should only be used in test environment");
  }

  const tables = tableNames.map(name => `"public"."${name}"`).join(", ");

  try {
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables} CASCADE;`);
  } catch (error) {
    console.log("Error cleaning tables:", error);
  }
};

/**
 * Seed test database with minimal required data
 */
export const seedTestDB = async (): Promise<void> => {
  // Add minimal seed data required for tests
  // This should be kept minimal - specific test data should be created in individual tests
};

/**
 * Create a transaction for test isolation
 */
export const createTestTransaction = async () => {
  return prisma.$transaction(async tx => {
    // Return transaction client for test usage
    return tx;
  });
};

/**
 * Run a test within an isolated transaction that automatically rolls back
 * This provides true test isolation without affecting the database
 *
 * @param callback - Test function that receives the transaction client
 * @returns The result of the test function
 */
export const withTestTransaction = async <T>(
  callback: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> => {
  let result: T;

  try {
    await prisma.$transaction(
      async tx => {
        result = await callback(tx);
        // Force rollback by throwing a custom error
        throw new TestRollbackError(result);
      },
      {
        maxWait: 30000, // 30 seconds max wait
        timeout: 60000, // 60 seconds timeout
      }
    );
  } catch (error) {
    if (error instanceof TestRollbackError) {
      return error.result as T;
    }
    throw error;
  }

  return result!;
};

/**
 * Custom error class for transaction rollback
 * Used internally to trigger automatic rollback while preserving test result
 */
class TestRollbackError extends Error {
  constructor(public result: unknown) {
    super("Test transaction rollback");
    this.name = "TestRollbackError";
  }
}

/**
 * Get Prisma client instance
 * Use this when you need direct database access in tests
 */
export const getPrismaClient = (): PrismaClient => {
  if (!prisma) {
    throw new Error("Database not initialized. Call setupTestDB first.");
  }
  return prisma;
};

/**
 * Check if database is connected
 */
export const isDatabaseConnected = async (): Promise<boolean> => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
};

export { prisma as testDB };
