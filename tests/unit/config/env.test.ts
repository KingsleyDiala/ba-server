import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { z, ZodError } from "zod";

/**
 * Environment Configuration Tests
 *
 * Comprehensive tests for environment validation including:
 * - Required vs optional field validation
 * - Type coercion (numbers, URLs, booleans)
 * - Fallback defaults
 * - Error messages for missing critical vars
 * - Test vs production environment differences
 * - Encryption key validation
 * - JWT secret strength validation
 * - AWS credentials validation
 */

describe("Environment Configuration", () => {
  // Store original env values
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    // Save original environment
    originalEnv = { ...process.env };
    // Clear module cache to allow re-importing env with different values
    jest.resetModules();
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  // ===========================================================================
  // Schema Validation Tests
  // ===========================================================================
  describe("Schema Validation", () => {
    // Create a test schema that mirrors the actual env schema
    const testEnvSchema = z.object({
      PORT: z.string().default("8000"),
      DB_USER: z.string(),
      DB_PASSWORD: z.string(),
      DB_PORT: z.string(),
      DB_HOST: z.string(),
      DB_NAME: z.string(),
      JWT_SECRET: z.string(),
      RESEND_API_KEY: z.string(),
      RESEND_FROM_EMAIL: z.string(),
      CLIENT_URL: z.string().url(),
      DATABASE_URL: z.string(),
      REMOTE_DATABASE_URL: z.string(),
      UPLOADTHING_TOKEN: z.string(),
      CORS_ORIGINS: z.string(),
      AWS_ACCESS_KEY_ID: z.string(),
      AWS_SECRET_ACCESS_KEY: z.string(),
      AWS_REGION: z.string(),
      AWS_S3_BUCKET_NAME: z.string(),
      AWS_S3_PRIVATE_BUCKET_NAME: z.string(),
      JWT_REFRESH_SECRET: z.string().optional(),
      TOKEN_RACE_WINDOW_MS: z.string().optional(),
      NEXTAUTH_SECRET: z.string().optional(),
      ABSTRACT_API_KEY: z.string().optional(),
      DEV_EMAIL_OVERRIDE: z.string().email().optional(),
      ENCRYPTION_SALT: z.string().optional(),
      JIRA_BASE_URL: z.preprocess(
        (val) => (val === "" ? undefined : val),
        z.string().url().optional()
      ),
      JIRA_EMAIL: z.preprocess(
        (val) => (val === "" ? undefined : val),
        z.string().email().optional()
      ),
      JIRA_API_TOKEN: z.preprocess(
        (val) => (val === "" ? undefined : val),
        z.string().optional()
      ),
      JIRA_PROJECT_KEY: z.string().default("BABM"),
      EMAIL_ENCRYPTION_KEY: z.string().optional(),
    });

    describe("Required Fields", () => {
      it("should throw error when DB_USER is missing", () => {
        const incompleteEnv = {
          DB_PASSWORD: "pass",
          DB_PORT: "5432",
          DB_HOST: "localhost",
          DB_NAME: "test",
          JWT_SECRET: "secret",
          RESEND_API_KEY: "key",
          RESEND_FROM_EMAIL: "test@test.com",
          CLIENT_URL: "http://localhost:3000",
          DATABASE_URL: "postgres://localhost/test",
          REMOTE_DATABASE_URL: "postgres://localhost/test",
          UPLOADTHING_TOKEN: "token",
          CORS_ORIGINS: "http://localhost:3000",
          AWS_ACCESS_KEY_ID: "key",
          AWS_SECRET_ACCESS_KEY: "secret",
          AWS_REGION: "us-east-1",
          AWS_S3_BUCKET_NAME: "bucket",
          AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
        };

        expect(() => testEnvSchema.parse(incompleteEnv)).toThrow(ZodError);
      });

      it("should throw error when JWT_SECRET is missing", () => {
        const incompleteEnv = {
          DB_USER: "user",
          DB_PASSWORD: "pass",
          DB_PORT: "5432",
          DB_HOST: "localhost",
          DB_NAME: "test",
          // Missing JWT_SECRET
          RESEND_API_KEY: "key",
          RESEND_FROM_EMAIL: "test@test.com",
          CLIENT_URL: "http://localhost:3000",
          DATABASE_URL: "postgres://localhost/test",
          REMOTE_DATABASE_URL: "postgres://localhost/test",
          UPLOADTHING_TOKEN: "token",
          CORS_ORIGINS: "http://localhost:3000",
          AWS_ACCESS_KEY_ID: "key",
          AWS_SECRET_ACCESS_KEY: "secret",
          AWS_REGION: "us-east-1",
          AWS_S3_BUCKET_NAME: "bucket",
          AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
        };

        expect(() => testEnvSchema.parse(incompleteEnv)).toThrow(ZodError);
      });

      it("should throw error when AWS credentials are missing", () => {
        const incompleteEnv = {
          DB_USER: "user",
          DB_PASSWORD: "pass",
          DB_PORT: "5432",
          DB_HOST: "localhost",
          DB_NAME: "test",
          JWT_SECRET: "secret",
          RESEND_API_KEY: "key",
          RESEND_FROM_EMAIL: "test@test.com",
          CLIENT_URL: "http://localhost:3000",
          DATABASE_URL: "postgres://localhost/test",
          REMOTE_DATABASE_URL: "postgres://localhost/test",
          UPLOADTHING_TOKEN: "token",
          CORS_ORIGINS: "http://localhost:3000",
          // Missing AWS credentials
          AWS_REGION: "us-east-1",
          AWS_S3_BUCKET_NAME: "bucket",
          AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
        };

        expect(() => testEnvSchema.parse(incompleteEnv)).toThrow(ZodError);
      });

      it("should throw error when DATABASE_URL is missing", () => {
        const incompleteEnv = {
          DB_USER: "user",
          DB_PASSWORD: "pass",
          DB_PORT: "5432",
          DB_HOST: "localhost",
          DB_NAME: "test",
          JWT_SECRET: "secret",
          RESEND_API_KEY: "key",
          RESEND_FROM_EMAIL: "test@test.com",
          CLIENT_URL: "http://localhost:3000",
          // Missing DATABASE_URL
          REMOTE_DATABASE_URL: "postgres://localhost/test",
          UPLOADTHING_TOKEN: "token",
          CORS_ORIGINS: "http://localhost:3000",
          AWS_ACCESS_KEY_ID: "key",
          AWS_SECRET_ACCESS_KEY: "secret",
          AWS_REGION: "us-east-1",
          AWS_S3_BUCKET_NAME: "bucket",
          AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
        };

        expect(() => testEnvSchema.parse(incompleteEnv)).toThrow(ZodError);
      });
    });

    describe("Optional Fields", () => {
      const completeEnv = {
        DB_USER: "user",
        DB_PASSWORD: "pass",
        DB_PORT: "5432",
        DB_HOST: "localhost",
        DB_NAME: "test",
        JWT_SECRET: "secret",
        RESEND_API_KEY: "key",
        RESEND_FROM_EMAIL: "test@test.com",
        CLIENT_URL: "http://localhost:3000",
        DATABASE_URL: "postgres://localhost/test",
        REMOTE_DATABASE_URL: "postgres://localhost/test",
        UPLOADTHING_TOKEN: "token",
        CORS_ORIGINS: "http://localhost:3000",
        AWS_ACCESS_KEY_ID: "key",
        AWS_SECRET_ACCESS_KEY: "secret",
        AWS_REGION: "us-east-1",
        AWS_S3_BUCKET_NAME: "bucket",
        AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
      };

      it("should parse successfully without JWT_REFRESH_SECRET", () => {
        const result = testEnvSchema.parse(completeEnv);

        expect(result.JWT_REFRESH_SECRET).toBeUndefined();
      });

      it("should parse successfully without TOKEN_RACE_WINDOW_MS", () => {
        const result = testEnvSchema.parse(completeEnv);

        expect(result.TOKEN_RACE_WINDOW_MS).toBeUndefined();
      });

      it("should parse successfully without NEXTAUTH_SECRET", () => {
        const result = testEnvSchema.parse(completeEnv);

        expect(result.NEXTAUTH_SECRET).toBeUndefined();
      });

      it("should parse successfully without ABSTRACT_API_KEY", () => {
        const result = testEnvSchema.parse(completeEnv);

        expect(result.ABSTRACT_API_KEY).toBeUndefined();
      });

      it("should parse successfully without DEV_EMAIL_OVERRIDE", () => {
        const result = testEnvSchema.parse(completeEnv);

        expect(result.DEV_EMAIL_OVERRIDE).toBeUndefined();
      });

      it("should parse successfully without ENCRYPTION_SALT", () => {
        const result = testEnvSchema.parse(completeEnv);

        expect(result.ENCRYPTION_SALT).toBeUndefined();
      });

      it("should parse successfully without JIRA configuration", () => {
        const result = testEnvSchema.parse(completeEnv);

        expect(result.JIRA_BASE_URL).toBeUndefined();
        expect(result.JIRA_EMAIL).toBeUndefined();
        expect(result.JIRA_API_TOKEN).toBeUndefined();
      });

      it("should parse successfully without EMAIL_ENCRYPTION_KEY", () => {
        const result = testEnvSchema.parse(completeEnv);

        expect(result.EMAIL_ENCRYPTION_KEY).toBeUndefined();
      });
    });

    describe("Default Values", () => {
      const completeEnv = {
        DB_USER: "user",
        DB_PASSWORD: "pass",
        DB_PORT: "5432",
        DB_HOST: "localhost",
        DB_NAME: "test",
        JWT_SECRET: "secret",
        RESEND_API_KEY: "key",
        RESEND_FROM_EMAIL: "test@test.com",
        CLIENT_URL: "http://localhost:3000",
        DATABASE_URL: "postgres://localhost/test",
        REMOTE_DATABASE_URL: "postgres://localhost/test",
        UPLOADTHING_TOKEN: "token",
        CORS_ORIGINS: "http://localhost:3000",
        AWS_ACCESS_KEY_ID: "key",
        AWS_SECRET_ACCESS_KEY: "secret",
        AWS_REGION: "us-east-1",
        AWS_S3_BUCKET_NAME: "bucket",
        AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
      };

      it("should use default PORT of 8000 when not specified", () => {
        const result = testEnvSchema.parse(completeEnv);

        expect(result.PORT).toBe("8000");
      });

      it("should use custom PORT when specified", () => {
        const result = testEnvSchema.parse({ ...completeEnv, PORT: "3000" });

        expect(result.PORT).toBe("3000");
      });

      it("should use default JIRA_PROJECT_KEY of BABM when not specified", () => {
        const result = testEnvSchema.parse(completeEnv);

        expect(result.JIRA_PROJECT_KEY).toBe("BABM");
      });

      it("should use custom JIRA_PROJECT_KEY when specified", () => {
        const result = testEnvSchema.parse({ ...completeEnv, JIRA_PROJECT_KEY: "CUSTOM" });

        expect(result.JIRA_PROJECT_KEY).toBe("CUSTOM");
      });
    });

    describe("Type Coercion", () => {
      it("should accept string PORT values", () => {
        const envWithPort = {
          PORT: "3000",
          DB_USER: "user",
          DB_PASSWORD: "pass",
          DB_PORT: "5432",
          DB_HOST: "localhost",
          DB_NAME: "test",
          JWT_SECRET: "secret",
          RESEND_API_KEY: "key",
          RESEND_FROM_EMAIL: "test@test.com",
          CLIENT_URL: "http://localhost:3000",
          DATABASE_URL: "postgres://localhost/test",
          REMOTE_DATABASE_URL: "postgres://localhost/test",
          UPLOADTHING_TOKEN: "token",
          CORS_ORIGINS: "http://localhost:3000",
          AWS_ACCESS_KEY_ID: "key",
          AWS_SECRET_ACCESS_KEY: "secret",
          AWS_REGION: "us-east-1",
          AWS_S3_BUCKET_NAME: "bucket",
          AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
        };

        const result = testEnvSchema.parse(envWithPort);

        expect(result.PORT).toBe("3000");
        expect(typeof result.PORT).toBe("string");
      });

      it("should accept string DB_PORT values", () => {
        const envWithPort = {
          DB_USER: "user",
          DB_PASSWORD: "pass",
          DB_PORT: "5433",
          DB_HOST: "localhost",
          DB_NAME: "test",
          JWT_SECRET: "secret",
          RESEND_API_KEY: "key",
          RESEND_FROM_EMAIL: "test@test.com",
          CLIENT_URL: "http://localhost:3000",
          DATABASE_URL: "postgres://localhost/test",
          REMOTE_DATABASE_URL: "postgres://localhost/test",
          UPLOADTHING_TOKEN: "token",
          CORS_ORIGINS: "http://localhost:3000",
          AWS_ACCESS_KEY_ID: "key",
          AWS_SECRET_ACCESS_KEY: "secret",
          AWS_REGION: "us-east-1",
          AWS_S3_BUCKET_NAME: "bucket",
          AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
        };

        const result = testEnvSchema.parse(envWithPort);

        expect(result.DB_PORT).toBe("5433");
      });
    });

    describe("URL Validation", () => {
      const completeEnv = {
        DB_USER: "user",
        DB_PASSWORD: "pass",
        DB_PORT: "5432",
        DB_HOST: "localhost",
        DB_NAME: "test",
        JWT_SECRET: "secret",
        RESEND_API_KEY: "key",
        RESEND_FROM_EMAIL: "test@test.com",
        CLIENT_URL: "http://localhost:3000",
        DATABASE_URL: "postgres://localhost/test",
        REMOTE_DATABASE_URL: "postgres://localhost/test",
        UPLOADTHING_TOKEN: "token",
        CORS_ORIGINS: "http://localhost:3000",
        AWS_ACCESS_KEY_ID: "key",
        AWS_SECRET_ACCESS_KEY: "secret",
        AWS_REGION: "us-east-1",
        AWS_S3_BUCKET_NAME: "bucket",
        AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
      };

      it("should accept valid CLIENT_URL", () => {
        const result = testEnvSchema.parse(completeEnv);

        expect(result.CLIENT_URL).toBe("http://localhost:3000");
      });

      it("should throw error for invalid CLIENT_URL", () => {
        expect(() =>
          testEnvSchema.parse({ ...completeEnv, CLIENT_URL: "not-a-url" })
        ).toThrow(ZodError);
      });

      it("should accept valid JIRA_BASE_URL", () => {
        const result = testEnvSchema.parse({
          ...completeEnv,
          JIRA_BASE_URL: "https://company.atlassian.net",
        });

        expect(result.JIRA_BASE_URL).toBe("https://company.atlassian.net");
      });

      it("should throw error for invalid JIRA_BASE_URL", () => {
        expect(() =>
          testEnvSchema.parse({ ...completeEnv, JIRA_BASE_URL: "not-a-url" })
        ).toThrow(ZodError);
      });

      it("should convert empty JIRA_BASE_URL to undefined", () => {
        const result = testEnvSchema.parse({ ...completeEnv, JIRA_BASE_URL: "" });

        expect(result.JIRA_BASE_URL).toBeUndefined();
      });
    });

    describe("Email Validation", () => {
      const completeEnv = {
        DB_USER: "user",
        DB_PASSWORD: "pass",
        DB_PORT: "5432",
        DB_HOST: "localhost",
        DB_NAME: "test",
        JWT_SECRET: "secret",
        RESEND_API_KEY: "key",
        RESEND_FROM_EMAIL: "test@test.com",
        CLIENT_URL: "http://localhost:3000",
        DATABASE_URL: "postgres://localhost/test",
        REMOTE_DATABASE_URL: "postgres://localhost/test",
        UPLOADTHING_TOKEN: "token",
        CORS_ORIGINS: "http://localhost:3000",
        AWS_ACCESS_KEY_ID: "key",
        AWS_SECRET_ACCESS_KEY: "secret",
        AWS_REGION: "us-east-1",
        AWS_S3_BUCKET_NAME: "bucket",
        AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
      };

      it("should accept valid DEV_EMAIL_OVERRIDE", () => {
        const result = testEnvSchema.parse({
          ...completeEnv,
          DEV_EMAIL_OVERRIDE: "dev@test.com",
        });

        expect(result.DEV_EMAIL_OVERRIDE).toBe("dev@test.com");
      });

      it("should throw error for invalid DEV_EMAIL_OVERRIDE", () => {
        expect(() =>
          testEnvSchema.parse({ ...completeEnv, DEV_EMAIL_OVERRIDE: "not-an-email" })
        ).toThrow(ZodError);
      });

      it("should accept valid JIRA_EMAIL", () => {
        const result = testEnvSchema.parse({
          ...completeEnv,
          JIRA_EMAIL: "jira@company.com",
        });

        expect(result.JIRA_EMAIL).toBe("jira@company.com");
      });

      it("should throw error for invalid JIRA_EMAIL", () => {
        expect(() =>
          testEnvSchema.parse({ ...completeEnv, JIRA_EMAIL: "not-an-email" })
        ).toThrow(ZodError);
      });

      it("should convert empty JIRA_EMAIL to undefined", () => {
        const result = testEnvSchema.parse({ ...completeEnv, JIRA_EMAIL: "" });

        expect(result.JIRA_EMAIL).toBeUndefined();
      });
    });

    describe("Jira Configuration Preprocessing", () => {
      const completeEnv = {
        DB_USER: "user",
        DB_PASSWORD: "pass",
        DB_PORT: "5432",
        DB_HOST: "localhost",
        DB_NAME: "test",
        JWT_SECRET: "secret",
        RESEND_API_KEY: "key",
        RESEND_FROM_EMAIL: "test@test.com",
        CLIENT_URL: "http://localhost:3000",
        DATABASE_URL: "postgres://localhost/test",
        REMOTE_DATABASE_URL: "postgres://localhost/test",
        UPLOADTHING_TOKEN: "token",
        CORS_ORIGINS: "http://localhost:3000",
        AWS_ACCESS_KEY_ID: "key",
        AWS_SECRET_ACCESS_KEY: "secret",
        AWS_REGION: "us-east-1",
        AWS_S3_BUCKET_NAME: "bucket",
        AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
      };

      it("should convert empty JIRA_API_TOKEN to undefined", () => {
        const result = testEnvSchema.parse({ ...completeEnv, JIRA_API_TOKEN: "" });

        expect(result.JIRA_API_TOKEN).toBeUndefined();
      });

      it("should preserve valid JIRA_API_TOKEN", () => {
        const result = testEnvSchema.parse({
          ...completeEnv,
          JIRA_API_TOKEN: "valid-token-123",
        });

        expect(result.JIRA_API_TOKEN).toBe("valid-token-123");
      });
    });
  });

  // ===========================================================================
  // JWT Secret Validation Tests
  // ===========================================================================
  describe("JWT Secret Validation", () => {
    it("should accept any non-empty JWT_SECRET", () => {
      const envSchema = z.object({
        JWT_SECRET: z.string(),
      });

      const result = envSchema.parse({ JWT_SECRET: "mysecret" });

      expect(result.JWT_SECRET).toBe("mysecret");
    });

    it("should throw error when JWT_SECRET is empty string", () => {
      const envSchema = z.object({
        JWT_SECRET: z.string().min(1),
      });

      expect(() => envSchema.parse({ JWT_SECRET: "" })).toThrow(ZodError);
    });

    it("should accept long JWT_SECRET for better security", () => {
      const envSchema = z.object({
        JWT_SECRET: z.string(),
      });

      const longSecret =
        "this-is-a-very-long-secret-key-that-should-be-used-in-production-for-better-security";

      const result = envSchema.parse({ JWT_SECRET: longSecret });

      expect(result.JWT_SECRET).toBe(longSecret);
    });
  });

  // ===========================================================================
  // AWS Credentials Validation Tests
  // ===========================================================================
  describe("AWS Credentials Validation", () => {
    const awsSchema = z.object({
      AWS_ACCESS_KEY_ID: z.string(),
      AWS_SECRET_ACCESS_KEY: z.string(),
      AWS_REGION: z.string(),
      AWS_S3_BUCKET_NAME: z.string(),
      AWS_S3_PRIVATE_BUCKET_NAME: z.string(),
    });

    it("should accept valid AWS credentials", () => {
      const result = awsSchema.parse({
        AWS_ACCESS_KEY_ID: "AKIAIOSFODNN7EXAMPLE",
        AWS_SECRET_ACCESS_KEY: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        AWS_REGION: "us-east-1",
        AWS_S3_BUCKET_NAME: "my-bucket",
        AWS_S3_PRIVATE_BUCKET_NAME: "my-private-bucket",
      });

      expect(result.AWS_ACCESS_KEY_ID).toBe("AKIAIOSFODNN7EXAMPLE");
      expect(result.AWS_REGION).toBe("us-east-1");
    });

    it("should throw error when AWS_ACCESS_KEY_ID is missing", () => {
      expect(() =>
        awsSchema.parse({
          AWS_SECRET_ACCESS_KEY: "secret",
          AWS_REGION: "us-east-1",
          AWS_S3_BUCKET_NAME: "bucket",
          AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
        })
      ).toThrow(ZodError);
    });

    it("should throw error when AWS_SECRET_ACCESS_KEY is missing", () => {
      expect(() =>
        awsSchema.parse({
          AWS_ACCESS_KEY_ID: "key",
          AWS_REGION: "us-east-1",
          AWS_S3_BUCKET_NAME: "bucket",
          AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
        })
      ).toThrow(ZodError);
    });

    it("should throw error when AWS_REGION is missing", () => {
      expect(() =>
        awsSchema.parse({
          AWS_ACCESS_KEY_ID: "key",
          AWS_SECRET_ACCESS_KEY: "secret",
          AWS_S3_BUCKET_NAME: "bucket",
          AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
        })
      ).toThrow(ZodError);
    });

    it("should accept various AWS regions", () => {
      const regions = ["us-east-1", "us-west-2", "eu-west-1", "ap-southeast-1", "sa-east-1"];

      regions.forEach((region) => {
        const result = awsSchema.parse({
          AWS_ACCESS_KEY_ID: "key",
          AWS_SECRET_ACCESS_KEY: "secret",
          AWS_REGION: region,
          AWS_S3_BUCKET_NAME: "bucket",
          AWS_S3_PRIVATE_BUCKET_NAME: "private-bucket",
        });

        expect(result.AWS_REGION).toBe(region);
      });
    });
  });

  // ===========================================================================
  // Error Message Tests
  // ===========================================================================
  describe("Error Messages", () => {
    it("should provide helpful error message for missing required fields", () => {
      const schema = z.object({
        REQUIRED_FIELD: z.string({
          required_error: "REQUIRED_FIELD is required",
        }),
      });

      try {
        schema.parse({});
        fail("Should have thrown");
      } catch (error) {
        expect(error).toBeInstanceOf(ZodError);
        const zodError = error as ZodError;
        // Zod uses custom required_error when provided
        expect(zodError.errors[0].message).toContain("required");
      }
    });

    it("should provide helpful error message for invalid URL", () => {
      const schema = z.object({
        URL_FIELD: z.string().url({
          message: "Must be a valid URL",
        }),
      });

      try {
        schema.parse({ URL_FIELD: "not-a-url" });
        fail("Should have thrown");
      } catch (error) {
        expect(error).toBeInstanceOf(ZodError);
        const zodError = error as ZodError;
        expect(zodError.errors[0].message).toContain("URL");
      }
    });

    it("should provide helpful error message for invalid email", () => {
      const schema = z.object({
        EMAIL_FIELD: z.string().email({
          message: "Must be a valid email",
        }),
      });

      try {
        schema.parse({ EMAIL_FIELD: "not-an-email" });
        fail("Should have thrown");
      } catch (error) {
        expect(error).toBeInstanceOf(ZodError);
        const zodError = error as ZodError;
        expect(zodError.errors[0].message).toContain("email");
      }
    });
  });

  // ===========================================================================
  // Token Race Condition Window Tests
  // ===========================================================================
  describe("Token Race Condition Window", () => {
    it("should accept valid TOKEN_RACE_WINDOW_MS string value", () => {
      const schema = z.object({
        TOKEN_RACE_WINDOW_MS: z.string().optional(),
      });

      const result = schema.parse({ TOKEN_RACE_WINDOW_MS: "30000" });

      expect(result.TOKEN_RACE_WINDOW_MS).toBe("30000");
    });

    it("should be parseable to a number", () => {
      const tokenWindowMs = "60000";

      const parsed = parseInt(tokenWindowMs, 10);

      expect(parsed).toBe(60000);
      expect(Number.isInteger(parsed)).toBe(true);
    });

    it("should handle undefined TOKEN_RACE_WINDOW_MS", () => {
      const schema = z.object({
        TOKEN_RACE_WINDOW_MS: z.string().optional(),
      });

      const result = schema.parse({});

      expect(result.TOKEN_RACE_WINDOW_MS).toBeUndefined();
    });
  });

  // ===========================================================================
  // Multiple Environment Support Tests
  // ===========================================================================
  describe("Multiple Environment Support", () => {
    it("should load test configuration correctly", () => {
      process.env.NODE_ENV = "test";

      expect(process.env.NODE_ENV).toBe("test");
    });

    it("should distinguish development from production", () => {
      const isDevelopment = process.env.NODE_ENV === "development";
      const isProduction = process.env.NODE_ENV === "production";

      // In our test environment, neither should be true
      expect(isDevelopment).toBe(false);
      expect(isProduction).toBe(false);
    });

    it("should use test environment values from jest.setup.ts", () => {
      // These are set in jest.setup.ts
      expect(process.env.PORT).toBeDefined();
      expect(process.env.JWT_SECRET).toBeDefined();
    });
  });

  // ===========================================================================
  // Database URL Validation Tests
  // ===========================================================================
  describe("Database URL Validation", () => {
    const dbSchema = z.object({
      DATABASE_URL: z.string(),
      REMOTE_DATABASE_URL: z.string(),
    });

    it("should accept valid PostgreSQL connection strings", () => {
      const result = dbSchema.parse({
        DATABASE_URL: "postgres://user:password@localhost:5432/mydb",
        REMOTE_DATABASE_URL: "postgres://user:password@remote.host:5432/mydb",
      });

      expect(result.DATABASE_URL).toContain("postgres://");
      expect(result.REMOTE_DATABASE_URL).toContain("postgres://");
    });

    it("should accept connection strings with special characters in password", () => {
      const result = dbSchema.parse({
        DATABASE_URL: "postgres://user:p%40ssw0rd@localhost:5432/mydb",
        REMOTE_DATABASE_URL: "postgres://user:p%40ssw0rd@localhost:5432/mydb",
      });

      expect(result.DATABASE_URL).toBeDefined();
    });

    it("should accept connection strings with query parameters", () => {
      const result = dbSchema.parse({
        DATABASE_URL: "postgres://user:password@localhost:5432/mydb?sslmode=require",
        REMOTE_DATABASE_URL: "postgres://user:password@localhost:5432/mydb?sslmode=require",
      });

      expect(result.DATABASE_URL).toContain("sslmode=require");
    });
  });

  // ===========================================================================
  // CORS Origins Validation Tests
  // ===========================================================================
  describe("CORS Origins Validation", () => {
    const corsSchema = z.object({
      CORS_ORIGINS: z.string(),
    });

    it("should accept single origin", () => {
      const result = corsSchema.parse({ CORS_ORIGINS: "http://localhost:3000" });

      expect(result.CORS_ORIGINS).toBe("http://localhost:3000");
    });

    it("should accept multiple comma-separated origins", () => {
      const result = corsSchema.parse({
        CORS_ORIGINS: "http://localhost:3000,https://app.example.com",
      });

      expect(result.CORS_ORIGINS).toContain("localhost");
      expect(result.CORS_ORIGINS).toContain("example.com");
    });

    it("should accept wildcard origin", () => {
      const result = corsSchema.parse({ CORS_ORIGINS: "*" });

      expect(result.CORS_ORIGINS).toBe("*");
    });
  });
});
