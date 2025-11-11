/**
 * Database Test Helpers
 * Utilities for setting up and cleaning test databases
 */

import { PrismaClient } from "@prisma/client";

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

export { prisma as testDB };
