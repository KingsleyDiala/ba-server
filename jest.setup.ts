import dotenv from "dotenv";
import path from "path";

// Ensure test environment variables are loaded before any modules
dotenv.config({ path: path.resolve(process.cwd(), ".env.test") });

// Silence console output during tests to reduce noise
// Using direct assignment instead of jest.spyOn to avoid module resolution issues
// TEMPORARILY DISABLED FOR DEBUGGING
// const noop = () => {};
// console.log = noop;
// console.error = noop;
// console.warn = noop;

// Set NODE_ENV to test to ensure proper test configuration
(process.env as any).NODE_ENV = "test";

// Disable rate limiting in tests
process.env.DISABLE_RATE_LIMIT = "true";

// Ensure all required environment variables are set for tests
// Use port 5433 which is the Docker test database (see docker-compose.test.yml)
const testDbUrl = "postgresql://test_user:test_password@localhost:5433/babm_test?schema=public";
const requiredEnvVars = {
  PORT: "8000",
  DB_USER: "test_user",
  DB_PASSWORD: "test_password",
  DB_PORT: "5433",
  DB_HOST: "localhost",
  DB_NAME: "babm_test",
  JWT_SECRET: "test_jwt_secret",
  NEXTAUTH_SECRET: "test_nextauth_secret",
  SENDGRID_API_KEY: "test_sendgrid_key",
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
};

// Set environment variables
// Always override database URLs to ensure we use the test database
// For other vars, only set if not already defined
Object.entries(requiredEnvVars).forEach(([key, value]) => {
  if (key.includes("DATABASE_URL") || key === "DB_PORT" || key === "DB_NAME" || !process.env[key]) {
    process.env[key] = value;
  }
});
