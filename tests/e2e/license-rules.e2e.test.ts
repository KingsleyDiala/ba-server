/**
 * E2E Test: License Rules (Führerschein Regeln)
 *
 * Comprehensive tests for German driving license prerequisites and credit rules:
 * - License Prerequisites CRUD (age requirements, prior license requirements)
 * - License Credit Rules CRUD (training hour reductions for class upgrades)
 * - Import default German rules (per FeV regulations)
 * - Filtering and query operations
 * - Permission and authorization checks
 * - Error handling and validation
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import request from "supertest";
import { createServer } from "../../src/utils/server.js";
import {
  testPrisma as _sharedTestPrisma,
  teardownTestDatabase,
  testDataGenerators,
  isDatabaseAvailable,
} from "./setup.js";
import { PrismaClient, CreditRuleType, TrainingHoursType } from "@prisma/client";
import bcrypt from "bcryptjs";
import type { Express } from "express";

// Test database connection string
const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ||
  "postgresql://test_user:test_password@localhost:5433/babm_test";

// Create a dedicated Prisma client for this test file.
// When running with --runInBand after other test suites, the shared testPrisma
// from setup.ts can get its connection corrupted by deadlocks during TRUNCATE
// operations. A fresh client avoids inheriting that corrupted state.
let testPrisma: PrismaClient;

/**
 * Initialize a fresh Prisma client and clean the database.
 * Uses TRUNCATE with retry logic to handle deadlocks when running with --runInBand.
 */
async function initializeAndCleanDatabase(maxRetries = 3): Promise<void> {
  // Create a fresh Prisma client
  testPrisma = new PrismaClient({
    datasources: { db: { url: TEST_DB_URL } },
  });
  await testPrisma.$connect();

  // Clean the database using TRUNCATE with retry on deadlock
  const TRUNCATE_ALL_SQL = `
    DO $$
    DECLARE
      tbl TEXT;
    BEGIN
      FOR tbl IN
        SELECT tablename FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename NOT LIKE '_prisma%'
      LOOP
        EXECUTE format('TRUNCATE TABLE %I CASCADE', tbl);
      END LOOP;
    END $$;
  `;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await testPrisma.$executeRawUnsafe(TRUNCATE_ALL_SQL);
      return; // Success
    } catch (error) {
      const isDeadlock =
        error instanceof Error &&
        (error.message.includes("deadlock") || error.message.includes("40P01"));

      if (isDeadlock && attempt < maxRetries) {
        console.log(`Deadlock detected during cleanup (attempt ${attempt}/${maxRetries}), retrying...`);
        // Reconnect to get a fresh connection pool
        await testPrisma.$disconnect();
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
        testPrisma = new PrismaClient({
          datasources: { db: { url: TEST_DB_URL } },
        });
        await testPrisma.$connect();
        continue;
      }
      throw error;
    }
  }
}

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: License Rules (Führerschein Regeln)", () => {
  let app: Express;
  const testPassword = "Test@Password123";
  let hashedPassword: string;

  // Test data IDs
  let testClassBId: string;
  let testClassBEId: string;
  let testClassAId: string;
  let testClassA1Id: string;
  let testClassA2Id: string;
  let adminAccountId: string;
  let adminAccessToken: string;
  let readOnlyAccessToken: string;

  // Helper to create permissions in database
  const createPermissions = async (permissionNames: string[]) => {
    const permissionIds: string[] = [];
    for (const name of permissionNames) {
      const existing = await testPrisma.permission.findUnique({
        where: { name },
      });
      if (existing) {
        permissionIds.push(existing.id);
      } else {
        const permission = await testPrisma.permission.create({
          data: { name },
        });
        permissionIds.push(permission.id);
      }
    }
    return permissionIds;
  };

  // Helper to create admin account with full permissions
  const createAdminAccount = async () => {
    const email = testDataGenerators.email();

    // Create the user record
    const user = await testPrisma.user.create({
      data: {
        first_name: "Admin",
        last_name: "LicenseRules",
        email,
      },
    });

    // Create the admin role
    const adminRole = await testPrisma.role.create({
      data: {
        name: `admin_license_rules_${Date.now()}`,
      },
    });

    // Create permissions and link to role
    const permissionNames = ["READ_FAHRSCHULE", "MANAGE_FAHRSCHULE"];

    const permissionIds = await createPermissions(permissionNames);

    // Link permissions to role
    for (const permissionId of permissionIds) {
      await testPrisma.rolePermission.create({
        data: {
          role_id: adminRole.id,
          permission_id: permissionId,
        },
      });
    }

    // Create the account
    const account = await testPrisma.account.create({
      data: {
        email,
        password: hashedPassword,
        entity_type: "USER",
        entity_id: user.id,
        email_verified: true,
        is_active: true,
        failed_login_attempts: 0,
      },
    });

    // Assign role to account
    await testPrisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: adminRole.id,
      },
    });

    // Login to get access token - use mobile client header to get tokens in response body
    const loginResponse = await request(app)
      .post("/api/v1/accounts/login")
      .set("X-Client-Type", "mobile")
      .send({
        email,
        password: testPassword,
      });

    if (loginResponse.status !== 200) {
      throw new Error(`Login failed: ${loginResponse.status} - ${JSON.stringify(loginResponse.body)}`);
    }

    // Extract access token from response body (mobile clients) or cookies
    let accessToken: string | undefined;

    // First try response body (mobile clients)
    if (loginResponse.body?.data?.tokens?.accessToken) {
      accessToken = loginResponse.body.data.tokens.accessToken;
    }

    // Fallback to cookies if not in body
    if (!accessToken) {
      const cookies = loginResponse.headers["set-cookie"];
      if (cookies) {
        const accessTokenCookie = (Array.isArray(cookies) ? cookies : [cookies]).find((c: string) =>
          c.startsWith("accessToken=")
        );
        if (accessTokenCookie) {
          accessToken = accessTokenCookie.split("=")[1].split(";")[0];
        }
      }
    }

    if (!accessToken) {
      throw new Error(
        `No access token in response. Status: ${loginResponse.status}, Body: ${JSON.stringify(loginResponse.body)}`
      );
    }

    return {
      accountId: account.id,
      accessToken: accessToken,
      email,
    };
  };

  // Helper to create read-only account (only READ_FAHRSCHULE permission)
  const createReadOnlyAccount = async () => {
    const email = testDataGenerators.email();

    const user = await testPrisma.user.create({
      data: {
        first_name: "ReadOnly",
        last_name: "User",
        email,
      },
    });

    const readOnlyRole = await testPrisma.role.create({
      data: {
        name: `readonly_license_rules_${Date.now()}`,
      },
    });

    const permissionIds = await createPermissions(["READ_FAHRSCHULE"]);

    for (const permissionId of permissionIds) {
      await testPrisma.rolePermission.create({
        data: {
          role_id: readOnlyRole.id,
          permission_id: permissionId,
        },
      });
    }

    const account = await testPrisma.account.create({
      data: {
        email,
        password: hashedPassword,
        entity_type: "USER",
        entity_id: user.id,
        email_verified: true,
        is_active: true,
        failed_login_attempts: 0,
      },
    });

    await testPrisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: readOnlyRole.id,
      },
    });

    // Login to get access token - use mobile client header to get tokens in response body
    const loginResponse = await request(app)
      .post("/api/v1/accounts/login")
      .set("X-Client-Type", "mobile")
      .send({
        email,
        password: testPassword,
      });

    // Extract access token from response body (mobile clients) or cookies
    let accessToken: string | undefined;

    // First try response body (mobile clients)
    if (loginResponse.body?.data?.tokens?.accessToken) {
      accessToken = loginResponse.body.data.tokens.accessToken;
    }

    // Fallback to cookies if not in body
    if (!accessToken) {
      const cookies = loginResponse.headers["set-cookie"];
      if (cookies) {
        const accessTokenCookie = (Array.isArray(cookies) ? cookies : [cookies]).find((c: string) =>
          c.startsWith("accessToken=")
        );
        if (accessTokenCookie) {
          accessToken = accessTokenCookie.split("=")[1].split(";")[0];
        }
      }
    }

    return accessToken || "";
  };

  // Helper to create test license classes
  const createTestClass = async (name: string, category: string = "CAR") => {
    const classRecord = await testPrisma.class.create({
      data: {
        name: `${name}_${Date.now()}`,
        description: `${name} License Class`,
        category,
        is_active: true,
      },
    });

    // Create training hours for this class
    await testPrisma.trainingHours.createMany({
      data: [
        { class_id: classRecord.id, type: TrainingHoursType.THEORY, mandatory_hours: 14 },
        { class_id: classRecord.id, type: TrainingHoursType.PRACTICAL, mandatory_hours: 12 },
        { class_id: classRecord.id, type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 3 },
        { class_id: classRecord.id, type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 4 },
        { class_id: classRecord.id, type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 5 },
      ],
    });

    return classRecord.id;
  };

  // Helper to create test prerequisite directly in database
  const createTestPrerequisite = async (overrides: Partial<{
    target_class_id: string;
    required_class_id: string | null;
    min_age: number;
    exam_min_age: number;
    min_months_held: number | null;
    allows_bf17: boolean;
    notes: string;
    is_active: boolean;
  }> = {}) => {
    return testPrisma.licensePrerequisite.create({
      data: {
        target_class_id: overrides.target_class_id || testClassBId,
        required_class_id: overrides.required_class_id ?? null,
        min_age: overrides.min_age ?? 16,
        exam_min_age: overrides.exam_min_age ?? 17,
        min_months_held: overrides.min_months_held ?? null,
        allows_bf17: overrides.allows_bf17 ?? false,
        notes: overrides.notes ?? null,
        is_active: overrides.is_active ?? true,
      },
      include: {
        target_class: true,
        required_class: true,
      },
    });
  };

  // Helper to create test credit rule directly in database
  const createTestCreditRule = async (overrides: Partial<{
    source_class_id: string;
    target_class_id: string;
    training_type: TrainingHoursType;
    credit_type: CreditRuleType;
    credit_value: number;
    min_months_held: number | null;
    description: string;
    is_active: boolean;
  }> = {}) => {
    return testPrisma.licenseCreditRule.create({
      data: {
        source_class_id: overrides.source_class_id || testClassA1Id,
        target_class_id: overrides.target_class_id || testClassA2Id,
        training_type: overrides.training_type || TrainingHoursType.PRACTICAL,
        credit_type: overrides.credit_type || CreditRuleType.WAIVE,
        credit_value: overrides.credit_value ?? 0,
        min_months_held: overrides.min_months_held ?? null,
        description: overrides.description ?? null,
        is_active: overrides.is_active ?? true,
      },
      include: {
        source_class: true,
        target_class: true,
      },
    });
  };

  beforeAll(async () => {
    // Create real app
    app = createServer();

    // Initialize a fresh Prisma client and clean the database.
    // Uses TRUNCATE with retry logic to handle deadlocks from previous test suites.
    await initializeAndCleanDatabase();

    // Hash password for test accounts
    hashedPassword = await bcrypt.hash(testPassword, 10);

    // Create test license classes (German license classes)
    testClassBId = await createTestClass("B", "CAR");
    testClassBEId = await createTestClass("BE", "CAR");
    testClassAId = await createTestClass("A", "MOTORCYCLE");
    testClassA1Id = await createTestClass("A1", "MOTORCYCLE");
    testClassA2Id = await createTestClass("A2", "MOTORCYCLE");

    // Create admin account with full permissions
    const adminData = await createAdminAccount();
    adminAccountId = adminData.accountId;
    adminAccessToken = adminData.accessToken;

    // Create read-only account
    readOnlyAccessToken = await createReadOnlyAccount();

    if (!adminAccessToken) {
      throw new Error("Failed to get admin access token");
    }
  });

  afterAll(async () => {
    // Disconnect our dedicated Prisma client
    if (testPrisma) {
      await testPrisma.$disconnect();
    }
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    // Clean license rules data before each test
    await testPrisma.licensePrerequisite.deleteMany({});
    await testPrisma.licenseCreditRule.deleteMany({});
  });

  // ============================================================================
  // SECTION 1: License Prerequisites CRUD Operations
  // ============================================================================

  describe("License Prerequisites CRUD Operations", () => {
    describe("POST /api/v1/fahrschule/license-rules/prerequisites - Create Prerequisite", () => {
      it("should create a license prerequisite with required fields", async () => {
        const payload = {
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        };

        console.log("Using admin access token:", adminAccessToken ? `${adminAccessToken.substring(0, 20)}...` : "NULL");

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        console.log("Response status:", response.status, "Body:", JSON.stringify(response.body).substring(0, 200));

        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("id");
        expect(response.body.data.target_class_id).toBe(testClassBId);
        expect(response.body.data.min_age).toBe(16);
        expect(response.body.data.exam_min_age).toBe(17);
        expect(response.body.data.is_active).toBe(true);

        // Verify in database
        const prerequisite = await testPrisma.licensePrerequisite.findUnique({
          where: { id: response.body.data.id },
        });
        expect(prerequisite).not.toBeNull();
      });

      it("should create a prerequisite with prior license requirement", async () => {
        const payload = {
          target_class_id: testClassBEId,
          required_class_id: testClassBId,
          min_age: 18,
          exam_min_age: 18,
          min_months_held: 0,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.required_class_id).toBe(testClassBId);
        expect(response.body.data.required_class).toBeTruthy();
      });

      it("should create a prerequisite with BF17 allowed", async () => {
        const payload = {
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
          allows_bf17: true,
          notes: "Begleitetes Fahren ab 17",
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.allows_bf17).toBe(true);
        expect(response.body.data.notes).toBe("Begleitetes Fahren ab 17");
      });

      it("should create a prerequisite with minimum holding period", async () => {
        // A2 requires A1 held for 24 months
        const payload = {
          target_class_id: testClassA2Id,
          required_class_id: testClassA1Id,
          min_age: 18,
          exam_min_age: 18,
          min_months_held: 24,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.min_months_held).toBe(24);
      });

      it("should reject duplicate prerequisite for same class combination", async () => {
        // Create first prerequisite
        await createTestPrerequisite({
          target_class_id: testClassBId,
          required_class_id: null,
          min_age: 16,
          exam_min_age: 17,
        });

        // Try to create duplicate
        const payload = {
          target_class_id: testClassBId,
          required_class_id: null,
          min_age: 17,
          exam_min_age: 18,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(409);
        expect(response.body.success).toBe(false);
      });

      it("should reject missing required fields", async () => {
        const payload = {
          target_class_id: testClassBId,
          // Missing min_age and exam_min_age
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it("should reject missing target_class_id", async () => {
        const payload = {
          min_age: 16,
          exam_min_age: 17,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(400);
      });

      it("should reject requests without MANAGE_FAHRSCHULE permission", async () => {
        const payload = {
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${readOnlyAccessToken}`)
          .send(payload);

        expect(response.status).toBe(403);
      });

      it("should reject unauthenticated requests", async () => {
        const payload = {
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .send(payload);

        expect(response.status).toBe(401);
      });

      it("should restore soft-deleted prerequisite when recreating", async () => {
        // Create and soft-delete a prerequisite
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        });

        await testPrisma.licensePrerequisite.update({
          where: { id: prerequisite.id },
          data: { deleted_at: new Date(), is_active: false },
        });

        // Recreate with same class combination but different values
        const payload = {
          target_class_id: testClassBId,
          min_age: 17,
          exam_min_age: 18,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.id).toBe(prerequisite.id); // Same ID (restored)
        expect(response.body.data.min_age).toBe(17); // New values
        expect(response.body.data.is_active).toBe(true);
        expect(response.body.data.deleted_at).toBeNull();
      });
    });

    describe("GET /api/v1/fahrschule/license-rules/prerequisites - List Prerequisites", () => {
      it("should list all active license prerequisites", async () => {
        // Create test prerequisites
        await createTestPrerequisite({ target_class_id: testClassBId, min_age: 16, exam_min_age: 17 });
        await createTestPrerequisite({ target_class_id: testClassA1Id, min_age: 15, exam_min_age: 16 });
        await createTestPrerequisite({ target_class_id: testClassAId, min_age: 24, exam_min_age: 24 });

        const response = await request(app)
          .get("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(Array.isArray(response.body.data)).toBe(true);
        expect(response.body.data.length).toBeGreaterThanOrEqual(3);
      });

      it("should include target_class and required_class relations", async () => {
        await createTestPrerequisite({
          target_class_id: testClassBEId,
          required_class_id: testClassBId,
          min_age: 18,
          exam_min_age: 18,
        });

        const response = await request(app)
          .get("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        const bePrereq = response.body.data.find(
          (p: any) => p.target_class_id === testClassBEId
        );
        expect(bePrereq).toBeDefined();
        expect(bePrereq.target_class).toBeTruthy();
        expect(bePrereq.required_class).toBeTruthy();
      });

      it("should not include inactive prerequisites", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
          is_active: false,
        });

        const response = await request(app)
          .get("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        const found = response.body.data.find((p: any) => p.id === prerequisite.id);
        expect(found).toBeUndefined();
      });

      it("should not include soft-deleted prerequisites", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        });

        await testPrisma.licensePrerequisite.update({
          where: { id: prerequisite.id },
          data: { deleted_at: new Date() },
        });

        const response = await request(app)
          .get("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        const found = response.body.data.find((p: any) => p.id === prerequisite.id);
        expect(found).toBeUndefined();
      });

      it("should allow read-only users to list prerequisites", async () => {
        await createTestPrerequisite({ target_class_id: testClassBId, min_age: 16, exam_min_age: 17 });

        const response = await request(app)
          .get("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${readOnlyAccessToken}`);

        expect(response.status).toBe(200);
      });
    });

    describe("GET /api/v1/fahrschule/license-rules/prerequisites/:id - Get Single Prerequisite", () => {
      it("should get a single prerequisite by ID", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
          allows_bf17: true,
          notes: "Test notes",
        });

        const response = await request(app)
          .get(`/api/v1/fahrschule/license-rules/prerequisites/${prerequisite.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.id).toBe(prerequisite.id);
        expect(response.body.data.min_age).toBe(16);
        expect(response.body.data.allows_bf17).toBe(true);
        expect(response.body.data.target_class).toBeTruthy();
      });

      it("should return 404 for non-existent prerequisite", async () => {
        const fakeId = "00000000-0000-0000-0000-000000000000";

        const response = await request(app)
          .get(`/api/v1/fahrschule/license-rules/prerequisites/${fakeId}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(404);
      });

      it("should return 404 for soft-deleted prerequisite", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        });

        await testPrisma.licensePrerequisite.update({
          where: { id: prerequisite.id },
          data: { deleted_at: new Date() },
        });

        const response = await request(app)
          .get(`/api/v1/fahrschule/license-rules/prerequisites/${prerequisite.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(404);
      });
    });

    describe("GET /api/v1/fahrschule/license-rules/classes/:classId/prerequisites - Get Prerequisites for Class", () => {
      it("should get prerequisites for a specific target class", async () => {
        // Create multiple prerequisites for the same target class
        await createTestPrerequisite({
          target_class_id: testClassAId,
          required_class_id: null,
          min_age: 24,
          exam_min_age: 24,
        });
        await createTestPrerequisite({
          target_class_id: testClassAId,
          required_class_id: testClassA2Id,
          min_age: 20,
          exam_min_age: 20,
          min_months_held: 24,
        });

        const response = await request(app)
          .get(`/api/v1/fahrschule/license-rules/classes/${testClassAId}/prerequisites`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body.data)).toBe(true);
        expect(response.body.data.length).toBe(2);
        response.body.data.forEach((prereq: any) => {
          expect(prereq.target_class_id).toBe(testClassAId);
        });
      });

      it("should return empty array for class with no prerequisites", async () => {
        const response = await request(app)
          .get(`/api/v1/fahrschule/license-rules/classes/${testClassBId}/prerequisites`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
      });
    });

    describe("PATCH /api/v1/fahrschule/license-rules/prerequisites/:id - Update Prerequisite", () => {
      it("should update prerequisite min_age", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        });

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/prerequisites/${prerequisite.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({ min_age: 17 });

        expect(response.status).toBe(200);
        expect(response.body.data.min_age).toBe(17);

        // Verify in database
        const updated = await testPrisma.licensePrerequisite.findUnique({
          where: { id: prerequisite.id },
        });
        expect(updated?.min_age).toBe(17);
      });

      it("should update prerequisite exam_min_age", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        });

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/prerequisites/${prerequisite.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({ exam_min_age: 18 });

        expect(response.status).toBe(200);
        expect(response.body.data.exam_min_age).toBe(18);
      });

      it("should update prerequisite allows_bf17 flag", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
          allows_bf17: false,
        });

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/prerequisites/${prerequisite.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({ allows_bf17: true });

        expect(response.status).toBe(200);
        expect(response.body.data.allows_bf17).toBe(true);
      });

      it("should update prerequisite notes", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        });

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/prerequisites/${prerequisite.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({ notes: "Updated notes for testing" });

        expect(response.status).toBe(200);
        expect(response.body.data.notes).toBe("Updated notes for testing");
      });

      it("should update prerequisite is_active flag", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
          is_active: true,
        });

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/prerequisites/${prerequisite.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({ is_active: false });

        expect(response.status).toBe(200);
        expect(response.body.data.is_active).toBe(false);
      });

      it("should return 404 for non-existent prerequisite", async () => {
        const fakeId = "00000000-0000-0000-0000-000000000000";

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/prerequisites/${fakeId}`)
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({ min_age: 18 });

        expect(response.status).toBe(404);
      });

      it("should reject update without MANAGE_FAHRSCHULE permission", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        });

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/prerequisites/${prerequisite.id}`)
          .set("Authorization", `Bearer ${readOnlyAccessToken}`)
          .send({ min_age: 18 });

        expect(response.status).toBe(403);
      });
    });

    describe("DELETE /api/v1/fahrschule/license-rules/prerequisites/:id - Delete Prerequisite", () => {
      it("should soft delete a prerequisite", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        });

        const response = await request(app)
          .delete(`/api/v1/fahrschule/license-rules/prerequisites/${prerequisite.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        // Verify soft deleted in database
        const deleted = await testPrisma.licensePrerequisite.findUnique({
          where: { id: prerequisite.id },
        });
        expect(deleted?.deleted_at).not.toBeNull();
        expect(deleted?.is_active).toBe(false);
      });

      it("should return 404 for non-existent prerequisite", async () => {
        const fakeId = "00000000-0000-0000-0000-000000000000";

        const response = await request(app)
          .delete(`/api/v1/fahrschule/license-rules/prerequisites/${fakeId}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(404);
      });

      it("should reject delete without MANAGE_FAHRSCHULE permission", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        });

        const response = await request(app)
          .delete(`/api/v1/fahrschule/license-rules/prerequisites/${prerequisite.id}`)
          .set("Authorization", `Bearer ${readOnlyAccessToken}`);

        expect(response.status).toBe(403);
      });
    });
  });

  // ============================================================================
  // SECTION 2: License Credit Rules CRUD Operations
  // ============================================================================

  describe("License Credit Rules CRUD Operations", () => {
    describe("POST /api/v1/fahrschule/license-rules/credit-rules - Create Credit Rule", () => {
      it("should create a credit rule with WAIVE type", async () => {
        const payload = {
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: "PRACTICAL",
          credit_type: "WAIVE",
          credit_value: 0,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("id");
        expect(response.body.data.source_class_id).toBe(testClassA1Id);
        expect(response.body.data.target_class_id).toBe(testClassA2Id);
        expect(response.body.data.training_type).toBe("PRACTICAL");
        expect(response.body.data.credit_type).toBe("WAIVE");
      });

      it("should create a credit rule with REDUCE_HOURS type", async () => {
        const payload = {
          source_class_id: testClassBId,
          target_class_id: testClassBEId,
          training_type: "SPECIAL_HIGHWAY",
          credit_type: "REDUCE_HOURS",
          credit_value: 2,
          description: "Reduced highway driving hours",
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.credit_type).toBe("REDUCE_HOURS");
        expect(response.body.data.credit_value).toBe(2);
        expect(response.body.data.description).toBe("Reduced highway driving hours");
      });

      it("should create a credit rule with REDUCE_PERCENT type", async () => {
        const payload = {
          source_class_id: testClassA2Id,
          target_class_id: testClassAId,
          training_type: "THEORY",
          credit_type: "REDUCE_PERCENT",
          credit_value: 50,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.credit_type).toBe("REDUCE_PERCENT");
        expect(response.body.data.credit_value).toBe(50);
      });

      it("should create a credit rule with minimum holding period requirement", async () => {
        const payload = {
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: "THEORY",
          credit_type: "WAIVE",
          credit_value: 0,
          min_months_held: 24,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.min_months_held).toBe(24);
      });

      it("should reject duplicate credit rule for same class/training type combination", async () => {
        // Create first credit rule
        await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        // Try to create duplicate
        const payload = {
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: "PRACTICAL",
          credit_type: "REDUCE_HOURS",
          credit_value: 5,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(409);
      });

      it("should reject missing required fields", async () => {
        const payload = {
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          // Missing training_type, credit_type, credit_value
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(400);
      });

      it("should reject requests without MANAGE_FAHRSCHULE permission", async () => {
        const payload = {
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: "PRACTICAL",
          credit_type: "WAIVE",
          credit_value: 0,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${readOnlyAccessToken}`)
          .send(payload);

        expect(response.status).toBe(403);
      });

      it("should restore soft-deleted credit rule when recreating", async () => {
        // Create and soft-delete a credit rule
        const creditRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        await testPrisma.licenseCreditRule.update({
          where: { id: creditRule.id },
          data: { deleted_at: new Date(), is_active: false },
        });

        // Recreate with same combination but different values
        const payload = {
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: "PRACTICAL",
          credit_type: "REDUCE_HOURS",
          credit_value: 5,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.id).toBe(creditRule.id); // Same ID (restored)
        expect(response.body.data.credit_type).toBe("REDUCE_HOURS"); // New values
        expect(response.body.data.credit_value).toBe(5);
        expect(response.body.data.is_active).toBe(true);
      });
    });

    describe("GET /api/v1/fahrschule/license-rules/credit-rules - List Credit Rules", () => {
      it("should list all credit rules", async () => {
        // Create test credit rules
        await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });
        await createTestCreditRule({
          source_class_id: testClassA2Id,
          target_class_id: testClassAId,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });
        await createTestCreditRule({
          source_class_id: testClassBId,
          target_class_id: testClassBEId,
          training_type: TrainingHoursType.SPECIAL_HIGHWAY,
          credit_type: CreditRuleType.REDUCE_HOURS,
          credit_value: 1,
        });

        const response = await request(app)
          .get("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(Array.isArray(response.body.data)).toBe(true);
        expect(response.body.data.length).toBeGreaterThanOrEqual(3);
      });

      it("should include source_class and target_class relations", async () => {
        await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        const response = await request(app)
          .get("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.data[0].source_class).toBeTruthy();
        expect(response.body.data[0].target_class).toBeTruthy();
      });

      it("should not include soft-deleted credit rules", async () => {
        const creditRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        await testPrisma.licenseCreditRule.update({
          where: { id: creditRule.id },
          data: { deleted_at: new Date() },
        });

        const response = await request(app)
          .get("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        const found = response.body.data.find((r: any) => r.id === creditRule.id);
        expect(found).toBeUndefined();
      });

      it("should allow read-only users to list credit rules", async () => {
        await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        const response = await request(app)
          .get("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${readOnlyAccessToken}`);

        expect(response.status).toBe(200);
      });
    });

    describe("GET /api/v1/fahrschule/license-rules/credit-rules/:id - Get Single Credit Rule", () => {
      it("should get a single credit rule by ID", async () => {
        const creditRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
          description: "Test description",
        });

        const response = await request(app)
          .get(`/api/v1/fahrschule/license-rules/credit-rules/${creditRule.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.id).toBe(creditRule.id);
        expect(response.body.data.training_type).toBe("PRACTICAL");
        expect(response.body.data.description).toBe("Test description");
      });

      it("should return 404 for non-existent credit rule", async () => {
        const fakeId = "00000000-0000-0000-0000-000000000000";

        const response = await request(app)
          .get(`/api/v1/fahrschule/license-rules/credit-rules/${fakeId}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(404);
      });

      it("should return 404 for soft-deleted credit rule", async () => {
        const creditRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        await testPrisma.licenseCreditRule.update({
          where: { id: creditRule.id },
          data: { deleted_at: new Date() },
        });

        const response = await request(app)
          .get(`/api/v1/fahrschule/license-rules/credit-rules/${creditRule.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(404);
      });
    });

    describe("GET /api/v1/fahrschule/license-rules/transitions/:sourceClassId/:targetClassId - Get Credit Rules for Transition", () => {
      it("should get credit rules for a specific class transition", async () => {
        // Create multiple credit rules for the same transition
        await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });
        await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.THEORY,
          credit_type: CreditRuleType.REDUCE_HOURS,
          credit_value: 6,
        });

        const response = await request(app)
          .get(`/api/v1/fahrschule/license-rules/transitions/${testClassA1Id}/${testClassA2Id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body.data)).toBe(true);
        expect(response.body.data.length).toBe(2);
        response.body.data.forEach((rule: any) => {
          expect(rule.source_class_id).toBe(testClassA1Id);
          expect(rule.target_class_id).toBe(testClassA2Id);
        });
      });

      it("should return empty array for transition with no credit rules", async () => {
        const response = await request(app)
          .get(`/api/v1/fahrschule/license-rules/transitions/${testClassBId}/${testClassAId}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
      });

      it("should only return active credit rules for transition", async () => {
        const activeRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
          is_active: true,
        });
        const inactiveRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.THEORY,
          credit_type: CreditRuleType.REDUCE_HOURS,
          credit_value: 6,
          is_active: false,
        });

        const response = await request(app)
          .get(`/api/v1/fahrschule/license-rules/transitions/${testClassA1Id}/${testClassA2Id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(1);
        expect(response.body.data[0].id).toBe(activeRule.id);
      });
    });

    describe("PATCH /api/v1/fahrschule/license-rules/credit-rules/:id - Update Credit Rule", () => {
      it("should update credit rule credit_type", async () => {
        const creditRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/credit-rules/${creditRule.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({ credit_type: "REDUCE_HOURS" });

        expect(response.status).toBe(200);
        expect(response.body.data.credit_type).toBe("REDUCE_HOURS");
      });

      it("should update credit rule credit_value", async () => {
        const creditRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.REDUCE_HOURS,
          credit_value: 2,
        });

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/credit-rules/${creditRule.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({ credit_value: 5 });

        expect(response.status).toBe(200);
        expect(response.body.data.credit_value).toBe(5);
      });

      it("should update credit rule min_months_held", async () => {
        const creditRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
          min_months_held: null,
        });

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/credit-rules/${creditRule.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({ min_months_held: 24 });

        expect(response.status).toBe(200);
        expect(response.body.data.min_months_held).toBe(24);
      });

      it("should update credit rule description", async () => {
        const creditRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/credit-rules/${creditRule.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({ description: "Updated description" });

        expect(response.status).toBe(200);
        expect(response.body.data.description).toBe("Updated description");
      });

      it("should update credit rule is_active flag", async () => {
        const creditRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
          is_active: true,
        });

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/credit-rules/${creditRule.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({ is_active: false });

        expect(response.status).toBe(200);
        expect(response.body.data.is_active).toBe(false);
      });

      it("should return 404 for non-existent credit rule", async () => {
        const fakeId = "00000000-0000-0000-0000-000000000000";

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/credit-rules/${fakeId}`)
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({ credit_value: 5 });

        expect(response.status).toBe(404);
      });

      it("should reject update without MANAGE_FAHRSCHULE permission", async () => {
        const creditRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        const response = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/credit-rules/${creditRule.id}`)
          .set("Authorization", `Bearer ${readOnlyAccessToken}`)
          .send({ credit_value: 5 });

        expect(response.status).toBe(403);
      });
    });

    describe("DELETE /api/v1/fahrschule/license-rules/credit-rules/:id - Delete Credit Rule", () => {
      it("should soft delete a credit rule", async () => {
        const creditRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        const response = await request(app)
          .delete(`/api/v1/fahrschule/license-rules/credit-rules/${creditRule.id}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        // Verify soft deleted in database
        const deleted = await testPrisma.licenseCreditRule.findUnique({
          where: { id: creditRule.id },
        });
        expect(deleted?.deleted_at).not.toBeNull();
        expect(deleted?.is_active).toBe(false);
      });

      it("should return 404 for non-existent credit rule", async () => {
        const fakeId = "00000000-0000-0000-0000-000000000000";

        const response = await request(app)
          .delete(`/api/v1/fahrschule/license-rules/credit-rules/${fakeId}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(404);
      });

      it("should reject delete without MANAGE_FAHRSCHULE permission", async () => {
        const creditRule = await createTestCreditRule({
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        const response = await request(app)
          .delete(`/api/v1/fahrschule/license-rules/credit-rules/${creditRule.id}`)
          .set("Authorization", `Bearer ${readOnlyAccessToken}`);

        expect(response.status).toBe(403);
      });
    });
  });

  // ============================================================================
  // SECTION 3: Import Default German Rules
  // ============================================================================

  describe("Import Default German Rules", () => {
    describe("POST /api/v1/fahrschule/license-rules/import-defaults - Import Default Rules", () => {
      // Need to create classes with exact names for the import to work
      let classBId: string;
      let classBEId: string;
      let classA1Id: string;
      let classA2Id: string;
      let classAId: string;
      let classCId: string;
      let classCEId: string;
      let classDId: string;
      let classD1Id: string;

      beforeEach(async () => {
        // Clean up any existing license rules first (they reference classes via FK)
        await testPrisma.licensePrerequisite.deleteMany({});
        await testPrisma.licenseCreditRule.deleteMany({});

        // Delete classes with exact names used by import-defaults.
        // Must clean up ALL tables that have FK references to Class first.
        const exactNames = ["B", "BE", "A1", "A2", "A", "C", "CE", "D", "D1"];
        const existingClasses = await testPrisma.class.findMany({
          where: { name: { in: exactNames } },
          select: { id: true },
        });
        const classIds = existingClasses.map((c) => c.id);

        if (classIds.length > 0) {
          // Clean all FK references to these classes using Prisma model methods
          // (avoids raw SQL which can corrupt connection on failure)
          await testPrisma.trainingHours.deleteMany({ where: { class_id: { in: classIds } } });
          await testPrisma.trainingProgress.deleteMany({ where: { class_id: { in: classIds } } });
          await testPrisma.costEstimate.deleteMany({ where: { class_id: { in: classIds } } });
          await testPrisma.bookingRequest.deleteMany({ where: { class_id: { in: classIds } } });
          await testPrisma.trainingAppointment.deleteMany({ where: { class_id: { in: classIds } } });
          await testPrisma.priceListItem.deleteMany({ where: { class_id: { in: classIds } } });
          await testPrisma.chapterCompletion.deleteMany({ where: { class_id: { in: classIds } } });
          // Now delete the classes themselves
          await testPrisma.class.deleteMany({ where: { id: { in: classIds } } });
        }

        // Create classes with exact names expected by importDefaultGermanRules
        const classB = await testPrisma.class.create({
          data: { name: "B", description: "Class B", category: "CAR", is_active: true },
        });
        classBId = classB.id;

        const classBE = await testPrisma.class.create({
          data: { name: "BE", description: "Class BE", category: "CAR", is_active: true },
        });
        classBEId = classBE.id;

        const classA1 = await testPrisma.class.create({
          data: { name: "A1", description: "Class A1", category: "MOTORCYCLE", is_active: true },
        });
        classA1Id = classA1.id;

        const classA2 = await testPrisma.class.create({
          data: { name: "A2", description: "Class A2", category: "MOTORCYCLE", is_active: true },
        });
        classA2Id = classA2.id;

        const classA = await testPrisma.class.create({
          data: { name: "A", description: "Class A", category: "MOTORCYCLE", is_active: true },
        });
        classAId = classA.id;

        const classC = await testPrisma.class.create({
          data: { name: "C", description: "Class C", category: "TRUCK", is_active: true },
        });
        classCId = classC.id;

        const classCE = await testPrisma.class.create({
          data: { name: "CE", description: "Class CE", category: "TRUCK", is_active: true },
        });
        classCEId = classCE.id;

        const classD = await testPrisma.class.create({
          data: { name: "D", description: "Class D", category: "BUS", is_active: true },
        });
        classDId = classD.id;

        const classD1 = await testPrisma.class.create({
          data: { name: "D1", description: "Class D1", category: "BUS", is_active: true },
        });
        classD1Id = classD1.id;
      });

      it("should import default German license prerequisites", async () => {
        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/import-defaults")
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.prerequisitesCreated).toBeGreaterThan(0);

        // Verify prerequisites were created
        const prerequisites = await testPrisma.licensePrerequisite.findMany({
          where: { deleted_at: null },
        });
        expect(prerequisites.length).toBeGreaterThan(0);

        // Check that B class prerequisite exists with BF17 flag
        const bPrereq = prerequisites.find(
          (p) => p.target_class_id === classBId && p.required_class_id === null
        );
        expect(bPrereq).toBeDefined();
        expect(bPrereq?.allows_bf17).toBe(true);
        expect(bPrereq?.min_age).toBe(16);
        expect(bPrereq?.exam_min_age).toBe(17);
      });

      it("should import default German license credit rules", async () => {
        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/import-defaults")
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.data.creditRulesCreated).toBeGreaterThan(0);

        // Verify credit rules were created
        const creditRules = await testPrisma.licenseCreditRule.findMany({
          where: { deleted_at: null },
        });
        expect(creditRules.length).toBeGreaterThan(0);

        // Check A1 -> A2 upgrade rule
        const a1ToA2Rule = creditRules.find(
          (r) =>
            r.source_class_id === classA1Id &&
            r.target_class_id === classA2Id &&
            r.training_type === "PRACTICAL"
        );
        expect(a1ToA2Rule).toBeDefined();
        expect(a1ToA2Rule?.credit_type).toBe("WAIVE");
      });

      it("should report errors for missing classes", async () => {
        // Delete some classes to cause errors - use deleteMany to avoid "not found" errors
        await testPrisma.class.deleteMany({ where: { id: classCId } });
        await testPrisma.class.deleteMany({ where: { id: classCEId } });

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/import-defaults")
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.data.errors.length).toBeGreaterThan(0);
        // Should still create rules for existing classes
        expect(response.body.data.prerequisitesCreated).toBeGreaterThan(0);
      });

      it("should not duplicate rules on multiple imports", async () => {
        // First import
        const response1 = await request(app)
          .post("/api/v1/fahrschule/license-rules/import-defaults")
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response1.status).toBe(200);
        const firstPrerequisitesCreated = response1.body.data.prerequisitesCreated;
        const firstCreditRulesCreated = response1.body.data.creditRulesCreated;

        // Second import
        const response2 = await request(app)
          .post("/api/v1/fahrschule/license-rules/import-defaults")
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response2.status).toBe(200);
        // Second import should create 0 new rules (all already exist)
        expect(response2.body.data.prerequisitesCreated).toBe(0);
        expect(response2.body.data.creditRulesCreated).toBe(0);

        // Total count should match first import
        const prerequisites = await testPrisma.licensePrerequisite.findMany({
          where: { deleted_at: null },
        });
        expect(prerequisites.length).toBeLessThanOrEqual(firstPrerequisitesCreated + 5); // Account for existing test data
      });

      it("should reject import without MANAGE_FAHRSCHULE permission", async () => {
        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/import-defaults")
          .set("Authorization", `Bearer ${readOnlyAccessToken}`);

        expect(response.status).toBe(403);
      });
    });
  });

  // ============================================================================
  // SECTION 4: Authorization and Error Handling
  // ============================================================================

  describe("Authorization and Error Handling", () => {
    describe("Unauthenticated Access", () => {
      it("should reject unauthenticated access to prerequisites list", async () => {
        const response = await request(app).get("/api/v1/fahrschule/license-rules/prerequisites");
        expect(response.status).toBe(401);
      });

      it("should reject unauthenticated access to credit rules list", async () => {
        const response = await request(app).get("/api/v1/fahrschule/license-rules/credit-rules");
        expect(response.status).toBe(401);
      });

      it("should reject unauthenticated access to import defaults", async () => {
        const response = await request(app).post("/api/v1/fahrschule/license-rules/import-defaults");
        expect(response.status).toBe(401);
      });
    });

    describe("Invalid Token", () => {
      it("should reject requests with invalid token", async () => {
        const response = await request(app)
          .get("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", "Bearer invalid-token-123");

        expect(response.status).toBe(401);
      });
    });

    describe("Insufficient Permissions", () => {
      it("should allow read operations with READ_FAHRSCHULE permission", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        });

        // List should work
        const listResponse = await request(app)
          .get("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${readOnlyAccessToken}`);
        expect(listResponse.status).toBe(200);

        // Get by ID should work
        const getResponse = await request(app)
          .get(`/api/v1/fahrschule/license-rules/prerequisites/${prerequisite.id}`)
          .set("Authorization", `Bearer ${readOnlyAccessToken}`);
        expect(getResponse.status).toBe(200);
      });

      it("should block write operations without MANAGE_FAHRSCHULE permission", async () => {
        const prerequisite = await createTestPrerequisite({
          target_class_id: testClassBId,
          min_age: 16,
          exam_min_age: 17,
        });

        // Create should fail
        const createResponse = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${readOnlyAccessToken}`)
          .send({ target_class_id: testClassA1Id, min_age: 15, exam_min_age: 16 });
        expect(createResponse.status).toBe(403);

        // Update should fail
        const updateResponse = await request(app)
          .patch(`/api/v1/fahrschule/license-rules/prerequisites/${prerequisite.id}`)
          .set("Authorization", `Bearer ${readOnlyAccessToken}`)
          .send({ min_age: 18 });
        expect(updateResponse.status).toBe(403);

        // Delete should fail
        const deleteResponse = await request(app)
          .delete(`/api/v1/fahrschule/license-rules/prerequisites/${prerequisite.id}`)
          .set("Authorization", `Bearer ${readOnlyAccessToken}`);
        expect(deleteResponse.status).toBe(403);
      });
    });

    describe("Data Integrity", () => {
      it("should not allow creating prerequisite with non-existent target class", async () => {
        const fakeClassId = "00000000-0000-0000-0000-000000000000";

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({
            target_class_id: fakeClassId,
            min_age: 16,
            exam_min_age: 17,
          });

        // Should fail due to foreign key constraint
        expect(response.status).toBeGreaterThanOrEqual(400);
      });

      it("should not allow creating credit rule with non-existent source class", async () => {
        const fakeClassId = "00000000-0000-0000-0000-000000000000";

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({
            source_class_id: fakeClassId,
            target_class_id: testClassA2Id,
            training_type: "PRACTICAL",
            credit_type: "WAIVE",
            credit_value: 0,
          });

        expect(response.status).toBeGreaterThanOrEqual(400);
      });

      it("should validate credit_type enum values", async () => {
        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({
            source_class_id: testClassA1Id,
            target_class_id: testClassA2Id,
            training_type: "PRACTICAL",
            credit_type: "INVALID_TYPE",
            credit_value: 0,
          });

        expect(response.status).toBeGreaterThanOrEqual(400);
      });

      it("should validate training_type enum values", async () => {
        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({
            source_class_id: testClassA1Id,
            target_class_id: testClassA2Id,
            training_type: "INVALID_TYPE",
            credit_type: "WAIVE",
            credit_value: 0,
          });

        expect(response.status).toBeGreaterThanOrEqual(400);
      });
    });
  });

  // ============================================================================
  // SECTION 5: German Driving License Specific Tests (FeV Regulations)
  // ============================================================================

  describe("German Driving License Specific Tests (FeV Regulations)", () => {
    describe("BF17 (Begleitetes Fahren ab 17) Rules", () => {
      it("should allow creating BF17 eligible prerequisite for Class B", async () => {
        const payload = {
          target_class_id: testClassBId,
          min_age: 16, // Can start learning at 16.5
          exam_min_age: 17, // Can take exam at 17
          allows_bf17: true,
          notes: "Begleitetes Fahren ab 17 (BF17)",
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.allows_bf17).toBe(true);
        expect(response.body.data.exam_min_age).toBe(17);
      });
    });

    describe("Motorcycle License Progression (A1 -> A2 -> A)", () => {
      it("should create correct A1 prerequisite (min age 16)", async () => {
        const payload = {
          target_class_id: testClassA1Id,
          min_age: 15, // Can start at 15.5
          exam_min_age: 16,
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.exam_min_age).toBe(16);
      });

      it("should create A2 prerequisite requiring A1 with 24 months holding period", async () => {
        const payload = {
          target_class_id: testClassA2Id,
          required_class_id: testClassA1Id,
          min_age: 18,
          exam_min_age: 18,
          min_months_held: 24,
          notes: "Stufenführerschein: A1 muss 2 Jahre besessen werden",
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.min_months_held).toBe(24);
        expect(response.body.data.required_class_id).toBe(testClassA1Id);
      });

      it("should create credit rule waiving practical lessons for A1 -> A2 upgrade", async () => {
        const payload = {
          source_class_id: testClassA1Id,
          target_class_id: testClassA2Id,
          training_type: "PRACTICAL",
          credit_type: "WAIVE",
          credit_value: 0,
          min_months_held: 24,
          description: "Bei 2 Jahren Vorbesitz von A1: Praktische Ausbildung entfällt",
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.credit_type).toBe("WAIVE");
        expect(response.body.data.min_months_held).toBe(24);
      });

      it("should create direct A prerequisite (min age 24 without A2)", async () => {
        const payload = {
          target_class_id: testClassAId,
          required_class_id: null,
          min_age: 24,
          exam_min_age: 24,
          notes: "Direkteinstieg Klasse A ab 24 Jahren",
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.exam_min_age).toBe(24);
        expect(response.body.data.required_class_id).toBeNull();
      });
    });

    describe("BE Prerequisite (Requires B)", () => {
      it("should create BE prerequisite requiring B license", async () => {
        const payload = {
          target_class_id: testClassBEId,
          required_class_id: testClassBId,
          min_age: 18,
          exam_min_age: 18,
          min_months_held: 0,
          notes: "BE setzt Klasse B voraus",
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.required_class_id).toBe(testClassBId);
        expect(response.body.data.min_months_held).toBe(0); // No minimum holding period
      });
    });

    describe("Training Hour Reductions (Vorbesitz)", () => {
      it("should create reduced special drives credit rule for B -> BE", async () => {
        // With B license, reduced special driving requirements for BE
        const payload = {
          source_class_id: testClassBId,
          target_class_id: testClassBEId,
          training_type: "SPECIAL_HIGHWAY",
          credit_type: "REDUCE_HOURS",
          credit_value: 1, // Reduce by 1 hour
          description: "Reduzierte Autobahnfahrten bei Vorbesitz B",
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.credit_type).toBe("REDUCE_HOURS");
        expect(response.body.data.credit_value).toBe(1);
      });

      it("should create percentage reduction credit rule", async () => {
        const payload = {
          source_class_id: testClassBId,
          target_class_id: testClassBEId,
          training_type: "THEORY",
          credit_type: "REDUCE_PERCENT",
          credit_value: 50, // 50% reduction
          description: "50% Theoriereduzierung bei Vorbesitz B",
        };

        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(201);
        expect(response.body.data.credit_type).toBe("REDUCE_PERCENT");
        expect(response.body.data.credit_value).toBe(50);
      });
    });
  });
});
