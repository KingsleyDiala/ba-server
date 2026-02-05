// This file runs before Jest is initialized
// It ensures environment variables are set before any modules are imported

import dotenv from "dotenv";
import path from "path";

// Set NODE_ENV first (using Object.defineProperty to avoid read-only property error)
if (!process.env.NODE_ENV) {
  Object.defineProperty(process.env, "NODE_ENV", {
    value: "test",
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

// Disable rate limiting for tests - must be set BEFORE modules are imported
// because rate limiter middleware evaluates this at module load time
process.env.DISABLE_RATE_LIMIT = "true";

// Load test environment variables
dotenv.config({ path: path.resolve(process.cwd(), ".env.test") });

// Use the Docker test database for e2e tests
// This ensures the Express app uses the same database as testPrisma
// The Docker test database runs on port 5433 (see docker-compose.test.yml)
const testDbUrl =
  process.env.TEST_DATABASE_URL ||
  "postgresql://test_user:test_password@localhost:5433/babm_test";

// Ensure all required environment variables are set
const requiredEnvVars: Record<string, string> = {
  PORT: "8000",
  DB_USER: "test_user",
  DB_PASSWORD: "test_password",
  DB_PORT: "5433",
  DB_HOST: "localhost",
  DB_NAME: "babm_test",
  JWT_SECRET: "test_jwt_secret",
  SENDGRID_API_KEY: "test_sendgrid_key",
  SENDGRID_TEMPLATE_ID: "test_template_id",
  SENDGRID_RESET_PASSWORD_TEMPLATE_ID: "test_reset_password_template_id",
  SENDGRID_SENDER_EMAIL: "test@example.com",
  CLIENT_URL: "http://localhost:3000",
  DATABASE_URL: testDbUrl,
  REMOTE_DATABASE_URL: testDbUrl,
  TEST_DATABASE_URL: testDbUrl,
  UPLOADTHING_TOKEN: "test_uploadthing_token",
  CORS_ORIGINS: "http://localhost:3000",
  AWS_ACCESS_KEY_ID: "test_access_key",
  AWS_SECRET_ACCESS_KEY: "test_secret_key",
  AWS_REGION: "us-east-1",
  AWS_S3_BUCKET_NAME: "test-bucket",
  AWS_S3_PRIVATE_BUCKET_NAME: "test-private-bucket",
  NEXTAUTH_SECRET: "test_nextauth_secret",
};

// Set environment variables (override all with test values)
Object.entries(requiredEnvVars).forEach(([key, value]) => {
  // Always set database URLs to ensure test DB is used
  // For other vars, only set if not already defined
  if (key.includes("DATABASE_URL") || !process.env[key]) {
    process.env[key] = value;
  }
});
