import { z } from "zod";
import dotenv from "dotenv";
import path from "path";

// Load environment variables based on NODE_ENV
if (process.env.NODE_ENV === "test") {
  dotenv.config({ path: path.resolve(process.cwd(), ".env.test") });
} else {
  // Load base .env first
  dotenv.config();

  // Overlay with database-specific env file if DB_ENV is set
  // Usage: DB_ENV=staging pnpm dev → loads .env.staging to override REMOTE_DATABASE_URL
  if (process.env.DB_ENV) {
    const overlayPath = path.resolve(process.cwd(), `.env.${process.env.DB_ENV}`);
    dotenv.config({ path: overlayPath, override: true });
    console.log(`[env] Loaded database overlay: .env.${process.env.DB_ENV}`);
  }
}

const envSchema = z.object({
  PORT: z.string().default("8000"),
  JWT_SECRET: z.string(),
  RESEND_API_KEY: z.string(),
  RESEND_FROM_EMAIL: z.string(),
  CLIENT_URL: z.string().url(),
  DATABASE_URL: z.string(),
  REMOTE_DATABASE_URL: z.string(),
  CORS_ORIGINS: z.string(),
  AWS_ACCESS_KEY_ID: z.string(),
  AWS_SECRET_ACCESS_KEY: z.string(),
  AWS_REGION: z.string(),
  AWS_S3_BUCKET_NAME: z.string(),
  AWS_S3_PRIVATE_BUCKET_NAME: z.string(),
  // JWT refresh token secret
  // SECURITY: REQUIRED in production - must be a separate secret from JWT_SECRET
  // In development, will derive from JWT_SECRET if not set (with a warning)
  JWT_REFRESH_SECRET: z.string().optional(),
  // Token race condition window in milliseconds (default: 30000 = 30 seconds)
  // Used to handle concurrent token refresh requests
  TOKEN_RACE_WINDOW_MS: z.string().optional(),
  ABSTRACT_API_KEY: z.string().optional(),
  // Development email override - redirects ALL emails to this address during testing
  DEV_EMAIL_OVERRIDE: z.string().email().optional(),
  // Encryption salt for sensitive data (optional - has default)
  ENCRYPTION_SALT: z.string().optional(),
  // Jira integration for issue reporting (optional - feature disabled if not configured)
  // Use preprocess to convert empty strings to undefined for optional URL/email fields
  JIRA_BASE_URL: z.preprocess(val => (val === "" ? undefined : val), z.string().url().optional()),
  JIRA_EMAIL: z.preprocess(val => (val === "" ? undefined : val), z.string().email().optional()),
  JIRA_API_TOKEN: z.preprocess(val => (val === "" ? undefined : val), z.string().optional()),
  JIRA_PROJECT_KEY: z.string().default("BABM"),
  // Email encryption key for IMAP/SMTP passwords (optional - has development fallback)
  EMAIL_ENCRYPTION_KEY: z.string().optional(),
  // Web Push (VAPID) keys for browser push notifications (optional - feature disabled if not set)
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  // VAPID subject is a mailto: URI or URL (not a bare email), so no email validation
  VAPID_SUBJECT: z.string().optional(),
});

// Parse environment variables with better error handling for tests
export const env = (() => {
  try {
    return envSchema.parse(process.env);
  } catch (error) {
    if (process.env.NODE_ENV === "test") {
      // In test environment, provide more helpful error messages
      console.error("Environment validation failed in test environment:", error);
      console.error("Make sure jest.setup.ts is configured properly and .env.test exists");
    }
    throw error;
  }
})();
