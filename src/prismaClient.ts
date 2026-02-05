import { PrismaClient } from "@prisma/client";

// Log database URL on first import (only in test environment for debugging)
if (process.env.NODE_ENV === "test") {
  console.log(
    "[PrismaClient] Initializing with DATABASE_URL:",
    process.env.REMOTE_DATABASE_URL?.substring(0, 50) + "..."
  );
}

const prisma = new PrismaClient({
  // Explicitly use the database URL from environment
  // This ensures we use REMOTE_DATABASE_URL as defined in schema.prisma
  datasources: {
    db: {
      url: process.env.REMOTE_DATABASE_URL,
    },
  },
});

export default prisma;
