// This file runs before Jest is initialized
// It ensures environment variables are set before any modules are imported

import dotenv from "dotenv";
import path from "path";

// Set NODE_ENV first
process.env.NODE_ENV = "test";

// Load test environment variables
dotenv.config({ path: path.resolve(process.cwd(), ".env.test") });

// Ensure all required environment variables are set
const requiredEnvVars = {
  PORT: "8000",
  DB_USER: "test_user",
  DB_PASSWORD: "test_password",
  DB_PORT: "5432",
  DB_HOST: "localhost",
  DB_NAME: "test_db",
  JWT_SECRET: "test_jwt_secret",
  SENDGRID_API_KEY: "test_sendgrid_key",
  CLIENT_URL: "http://localhost:3000",
  DATABASE_URL: "postgres://test_user:test_password@localhost:5432/test_db",
  REMOTE_DATABASE_URL:
    "postgres://test_user:test_password@localhost:5432/test_db",
  UPLOADTHING_TOKEN: "test_uploadthing_token",
  CORS_ORIGINS: "http://localhost:3000",
  AWS_ACCESS_KEY_ID: "test_access_key",
  AWS_SECRET_ACCESS_KEY: "test_secret_key",
  AWS_REGION: "us-east-1",
  AWS_S3_BUCKET_NAME: "test-bucket",
  AWS_S3_PRIVATE_BUCKET_NAME: "test-private-bucket",
};

// Set missing environment variables
Object.entries(requiredEnvVars).forEach(([key, value]) => {
  if (!process.env[key]) {
    process.env[key] = value;
  }
});
