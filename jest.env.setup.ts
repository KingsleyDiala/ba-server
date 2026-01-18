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

// Load test environment variables
dotenv.config({ path: path.resolve(process.cwd(), ".env.test") });

// In CI, use TEST_DATABASE_URL for all database connections
// This ensures the Express app uses the same database as testPrisma
const ciTestDbUrl = process.env.CI ? process.env.TEST_DATABASE_URL : undefined;

// Ensure all required environment variables are set
const requiredEnvVars: Record<string, string> = {
  PORT: "8000",
  DB_USER: "kingsley-diala",
  DB_PASSWORD: "",
  DB_PORT: "5432",
  DB_HOST: "localhost",
  DB_NAME: "ba_test_db",
  JWT_SECRET: "test_jwt_secret",
  SENDGRID_API_KEY: "test_sendgrid_key",
  SENDGRID_TEMPLATE_ID: "test_template_id",
  SENDGRID_RESET_PASSWORD_TEMPLATE_ID: "test_reset_password_template_id",
  SENDGRID_SENDER_EMAIL: "test@example.com",
  CLIENT_URL: "http://localhost:3000",
  DATABASE_URL: ciTestDbUrl || "postgres://kingsley-diala@localhost:5432/ba_test_db",
  REMOTE_DATABASE_URL: ciTestDbUrl || "postgres://kingsley-diala@localhost:5432/ba_test_db",
  TEST_DATABASE_URL: ciTestDbUrl || "postgresql://kingsley-diala@localhost:5432/ba_test_db?schema=public",
  UPLOADTHING_TOKEN: "test_uploadthing_token",
  CORS_ORIGINS: "http://localhost:3000",
  AWS_ACCESS_KEY_ID: "test_access_key",
  AWS_SECRET_ACCESS_KEY: "test_secret_key",
  AWS_REGION: "us-east-1",
  AWS_S3_BUCKET_NAME: "test-bucket",
  AWS_S3_PRIVATE_BUCKET_NAME: "test-private-bucket",
  NEXTAUTH_SECRET: "test_nextauth_secret",
};

// Set missing environment variables
Object.entries(requiredEnvVars).forEach(([key, value]) => {
  if (!process.env[key]) {
    process.env[key] = value;
  }
});
