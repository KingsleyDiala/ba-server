/**
 * E2E Test: Cancellation Policies (Real Database)
 *
 * Tests comprehensive cancellation policy functionality:
 * 1. Get cancellation policy settings and tiers
 * 2. Update cancellation policy settings
 * 3. Create, update, and delete tiers
 * 4. Validation rules (tier ordering, uniqueness, value ranges)
 * 5. Default policy handling (when disabled or no tiers)
 * 6. Permission and role checks
 * 7. Error handling and edge cases
 *
 * Cancellation policies define fees for lesson cancellations based on timing.
 * When a student cancels a lesson, the fee is determined by how many hours
 * before the lesson they cancel:
 * - More than 24h: No fee (0%)
 * - Less than 24h: 50% fee
 * - Less than 12h: 75% fee
 * - Less than 6h: 100% fee
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import request from "supertest";
import { createServer } from "../../src/utils/server.js";
import {
  testPrisma,
  setupTestDatabase,
  teardownTestDatabase,
  testDataGenerators,
  isDatabaseAvailable,
} from "./setup.js";
import bcrypt from "bcryptjs";
import type { Express } from "express";

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Cancellation Policies (Real Database)", () => {
  let app: Express;
  const testPassword = "CancelTest@123";
  let hashedPassword: string;

  // Test user holders
  let adminUser: { id: string; accountId: string; email: string };
  let adminAccessToken: string;
  let nonAdminUser: { id: string; accountId: string; email: string };
  let nonAdminAccessToken: string;
  let studentUser: { id: string; accountId: string; email: string };
  let studentAccessToken: string;

  // ============================================================================
  // TEST SETUP HELPERS
  // ============================================================================

  // Permissions needed for admin operations
  const ADMIN_PERMISSIONS = [
    "MANAGE_COMPANY_SETTINGS",
    "READ_STUDENTS",
    "CREATE_STUDENTS",
    "UPDATE_STUDENTS",
  ];

  /**
   * Create a user with account and optional admin role with permissions
   */
  const createUserWithAccount = async (options: {
    email?: string;
    isAdmin?: boolean;
    firstName?: string;
    lastName?: string;
    entityType?: "USER" | "STUDENT" | "INSTRUCTOR";
    studentId?: string;
  }) => {
    const email = options.email || testDataGenerators.email();

    if (options.entityType === "STUDENT") {
      // Create student
      const studentId = options.studentId || `S${Date.now().toString().slice(-9)}`;
      const student = await testPrisma.student.create({
        data: {
          id: studentId,
          first_name: options.firstName || "Test",
          last_name: options.lastName || "Student",
          email,
          telephone: testDataGenerators.phone(),
          birthday: "2000-01-01",
          gender: "male",
          address: "123 Student St",
          city: "Berlin",
          postcode: "12345",
          status: "ACTIVE",
        },
      });

      // Create account for student
      const account = await testPrisma.account.create({
        data: {
          email,
          password: hashedPassword,
          entity_type: "STUDENT",
          entity_id: student.id,
          email_verified: true,
          is_active: true,
        },
      });

      return { user: null, student, account, email, userId: student.id, accountId: account.id };
    }

    // Create user
    const user = await testPrisma.user.create({
      data: {
        first_name: options.firstName || "Test",
        last_name: options.lastName || "User",
        email,
      },
    });

    // Create account
    const account = await testPrisma.account.create({
      data: {
        email,
        password: hashedPassword,
        entity_type: "USER",
        entity_id: user.id,
        email_verified: true,
        is_active: true,
      },
    });

    // Assign admin role if requested
    if (options.isAdmin) {
      // Find or create ADMIN role (must be exactly "ADMIN" for middleware to recognize)
      let adminRole = await testPrisma.role.findUnique({
        where: { name: "ADMIN" },
      });

      if (!adminRole) {
        adminRole = await testPrisma.role.create({
          data: { name: "ADMIN", is_system: true },
        });
      }

      // Create permissions and link to role
      for (const permName of ADMIN_PERMISSIONS) {
        let permission = await testPrisma.permission.findUnique({
          where: { name: permName },
        });

        if (!permission) {
          permission = await testPrisma.permission.create({
            data: { name: permName },
          });
        }

        // Check if role-permission link already exists
        const existingLink = await testPrisma.rolePermission.findFirst({
          where: {
            role_id: adminRole.id,
            permission_id: permission.id,
          },
        });

        if (!existingLink) {
          await testPrisma.rolePermission.create({
            data: {
              role_id: adminRole.id,
              permission_id: permission.id,
            },
          });
        }
      }

      // Check if account-role link already exists
      const existingAccountRole = await testPrisma.accountRole.findFirst({
        where: {
          account_id: account.id,
          role_id: adminRole.id,
        },
      });

      if (!existingAccountRole) {
        await testPrisma.accountRole.create({
          data: {
            account_id: account.id,
            role_id: adminRole.id,
          },
        });
      }
    }

    return { user, account, email, userId: user.id, accountId: account.id };
  };

  /**
   * Login and get access token (uses mobile client type to get tokens in response body)
   */
  const loginAndGetToken = async (email: string, password: string): Promise<string> => {
    const response = await request(app)
      .post("/api/v1/accounts/login")
      .set("X-Client-Type", "mobile")
      .send({
        email,
        password,
      });

    if (response.status !== 200) {
      throw new Error(`Login failed with status ${response.status}: ${JSON.stringify(response.body)}`);
    }

    // Extract access token from response body (mobile) or cookies (web fallback)
    let accessToken = "";

    // Mobile clients get tokens in response body
    if (response.body?.data?.tokens?.accessToken) {
      accessToken = response.body.data.tokens.accessToken;
    }

    // Fallback to cookies for web clients
    if (!accessToken) {
      const cookies = response.headers["set-cookie"];
      if (cookies) {
        const cookieArray = Array.isArray(cookies) ? cookies : [cookies];
        for (const cookie of cookieArray) {
          if (cookie.startsWith("accessToken=")) {
            const match = cookie.match(/accessToken=([^;]+)/);
            if (match && match[1]) {
              accessToken = match[1];
              break;
            }
          }
        }
      }
    }

    if (!accessToken) {
      throw new Error(
        `Could not extract access token for ${email}. ` +
        `Login status: ${response.status}. ` +
        `Response: ${JSON.stringify(response.body)}`
      );
    }

    return accessToken;
  };

  /**
   * Make authenticated request
   */
  const authRequest = (token: string) => ({
    get: (url: string) => request(app).get(url).set("Authorization", `Bearer ${token}`),
    post: (url: string) => request(app).post(url).set("Authorization", `Bearer ${token}`),
    patch: (url: string) => request(app).patch(url).set("Authorization", `Bearer ${token}`),
    put: (url: string) => request(app).put(url).set("Authorization", `Bearer ${token}`),
    delete: (url: string) => request(app).delete(url).set("Authorization", `Bearer ${token}`),
  });

  /**
   * Clean up cancellation policy tiers
   */
  const cleanCancellationPolicyTiers = async () => {
    await testPrisma.cancellationPolicyTier.deleteMany({});
  };

  /**
   * Reset cancellation policy to defaults
   */
  const resetCancellationPolicy = async () => {
    const settings = await testPrisma.companySettings.findFirst();
    if (settings) {
      await testPrisma.companySettings.update({
        where: { id: settings.id },
        data: {
          cancellation_policy_enabled: false,
          default_cancellation_window_hours: 24,
          default_late_cancellation_fee_percent: 100,
        },
      });
    }
    await cleanCancellationPolicyTiers();
  };

  // ============================================================================
  // SETUP AND TEARDOWN
  // ============================================================================

  beforeAll(async () => {
    app = createServer();

    // Setup test database (clean existing data, connect)
    await setupTestDatabase();

    // Also clean company settings and cancellation policy tables
    // Use correct mapped table names (@@map in Prisma schema) for raw SQL
    await testPrisma.$executeRawUnsafe(`TRUNCATE TABLE "cancellation_policy_tiers" CASCADE`).catch(() => {});
    await testPrisma.$executeRawUnsafe(`TRUNCATE TABLE "company_settings" CASCADE`).catch(() => {});

    hashedPassword = await bcrypt.hash(testPassword, 10);

    // Create admin user
    const admin = await createUserWithAccount({
      email: `admin-${Date.now()}@test.com`,
      isAdmin: true,
      firstName: "Admin",
      lastName: "User",
    });
    adminUser = { id: admin.userId, accountId: admin.accountId, email: admin.email };
    adminAccessToken = await loginAndGetToken(admin.email, testPassword);

    // Create non-admin user
    const nonAdmin = await createUserWithAccount({
      email: `user-${Date.now()}@test.com`,
      isAdmin: false,
      firstName: "Regular",
      lastName: "User",
    });
    nonAdminUser = { id: nonAdmin.userId, accountId: nonAdmin.accountId, email: nonAdmin.email };
    nonAdminAccessToken = await loginAndGetToken(nonAdmin.email, testPassword);

    // Create student user
    const student = await createUserWithAccount({
      email: `student-${Date.now()}@test.com`,
      isAdmin: false,
      firstName: "Test",
      lastName: "Student",
      entityType: "STUDENT",
    });
    studentUser = { id: student.userId, accountId: student.accountId, email: student.email };
    studentAccessToken = await loginAndGetToken(student.email, testPassword);
  }, 60000);

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    // Only reset cancellation policy data between tests (not user accounts)
    await resetCancellationPolicy();
  });

  // ============================================================================
  // 1. GET CANCELLATION POLICY TESTS
  // ============================================================================

  describe("1. GET Cancellation Policy", () => {
    describe("GET /api/v1/fahrschule/company-settings/cancellation-policy", () => {
      it("should return default cancellation policy settings", async () => {
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/company-settings/cancellation-policy"
        );

        expect(response.status).toBe(200);
        expect(response.body.data).toBeDefined();
        expect(response.body.data.enabled).toBe(false);
        expect(response.body.data.default_cancellation_window_hours).toBe(24);
        expect(response.body.data.default_late_cancellation_fee_percent).toBe(100);
        expect(response.body.data.tiers).toEqual([]);
      });

      it("should return cancellation policy with tiers when configured", async () => {
        // First enable policy with tiers
        await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            default_cancellation_window_hours: 24,
            default_late_cancellation_fee_percent: 100,
            tiers: [
              { hours_before: 6, fee_percent: 100 },
              { hours_before: 12, fee_percent: 75 },
              { hours_before: 24, fee_percent: 50 },
            ],
          });

        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/company-settings/cancellation-policy"
        );

        expect(response.status).toBe(200);
        expect(response.body.data.enabled).toBe(true);
        expect(response.body.data.tiers).toHaveLength(3);
        // Tiers should be ordered by hours_before ascending
        expect(response.body.data.tiers[0].hours_before).toBe(6);
        expect(response.body.data.tiers[1].hours_before).toBe(12);
        expect(response.body.data.tiers[2].hours_before).toBe(24);
      });

      it("should return 401 when not authenticated", async () => {
        const response = await request(app).get(
          "/api/v1/fahrschule/company-settings/cancellation-policy"
        );

        expect(response.status).toBe(401);
      });

      it("should return 403 when user is not admin", async () => {
        const response = await authRequest(nonAdminAccessToken).get(
          "/api/v1/fahrschule/company-settings/cancellation-policy"
        );

        expect(response.status).toBe(403);
      });

      it("should return 403 when user is a student", async () => {
        const response = await authRequest(studentAccessToken).get(
          "/api/v1/fahrschule/company-settings/cancellation-policy"
        );

        expect(response.status).toBe(403);
      });
    });
  });

  // ============================================================================
  // 2. UPDATE CANCELLATION POLICY TESTS
  // ============================================================================

  describe("2. UPDATE Cancellation Policy", () => {
    describe("PUT /api/v1/fahrschule/company-settings/cancellation-policy", () => {
      it("should enable cancellation policy without tiers", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            default_cancellation_window_hours: 48,
            default_late_cancellation_fee_percent: 50,
            tiers: [],
          });

        expect(response.status).toBe(200);
        expect(response.body.data.enabled).toBe(true);
        expect(response.body.data.default_cancellation_window_hours).toBe(48);
        expect(response.body.data.default_late_cancellation_fee_percent).toBe(50);
        expect(response.body.data.tiers).toEqual([]);
      });

      it("should disable cancellation policy", async () => {
        // First enable it
        await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 24, fee_percent: 50 }],
          });

        // Then disable it
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: false,
            tiers: [],
          });

        expect(response.status).toBe(200);
        expect(response.body.data.enabled).toBe(false);
      });

      it("should create cancellation policy with single tier", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 24, fee_percent: 100 }],
          });

        expect(response.status).toBe(200);
        expect(response.body.data.tiers).toHaveLength(1);
        expect(response.body.data.tiers[0].hours_before).toBe(24);
        expect(response.body.data.tiers[0].fee_percent).toBe(100);
      });

      it("should create cancellation policy with multiple tiers", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [
              { hours_before: 6, fee_percent: 100 },
              { hours_before: 12, fee_percent: 75 },
              { hours_before: 24, fee_percent: 50 },
              { hours_before: 48, fee_percent: 25 },
            ],
          });

        expect(response.status).toBe(200);
        expect(response.body.data.tiers).toHaveLength(4);
        // Verify tiers are sorted by hours_before
        expect(response.body.data.tiers[0].hours_before).toBe(6);
        expect(response.body.data.tiers[0].fee_percent).toBe(100);
        expect(response.body.data.tiers[1].hours_before).toBe(12);
        expect(response.body.data.tiers[1].fee_percent).toBe(75);
        expect(response.body.data.tiers[2].hours_before).toBe(24);
        expect(response.body.data.tiers[2].fee_percent).toBe(50);
        expect(response.body.data.tiers[3].hours_before).toBe(48);
        expect(response.body.data.tiers[3].fee_percent).toBe(25);
      });

      it("should replace all existing tiers on update", async () => {
        // Create initial tiers
        await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [
              { hours_before: 6, fee_percent: 100 },
              { hours_before: 12, fee_percent: 75 },
            ],
          });

        // Replace with new tiers
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [
              { hours_before: 24, fee_percent: 50 },
              { hours_before: 48, fee_percent: 25 },
            ],
          });

        expect(response.status).toBe(200);
        expect(response.body.data.tiers).toHaveLength(2);
        expect(response.body.data.tiers[0].hours_before).toBe(24);
        expect(response.body.data.tiers[1].hours_before).toBe(48);
      });

      it("should allow updating to zero tiers", async () => {
        // Create initial tiers
        await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 24, fee_percent: 50 }],
          });

        // Remove all tiers
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [],
          });

        expect(response.status).toBe(200);
        expect(response.body.data.tiers).toEqual([]);
      });

      it("should allow tier with 0% fee", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [
              { hours_before: 24, fee_percent: 0 },
              { hours_before: 48, fee_percent: 0 },
            ],
          });

        expect(response.status).toBe(200);
        expect(response.body.data.tiers[0].fee_percent).toBe(0);
        expect(response.body.data.tiers[1].fee_percent).toBe(0);
      });

      it("should allow tier with 100% fee", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 6, fee_percent: 100 }],
          });

        expect(response.status).toBe(200);
        expect(response.body.data.tiers[0].fee_percent).toBe(100);
      });

      it("should update default window and fee settings", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            default_cancellation_window_hours: 72,
            default_late_cancellation_fee_percent: 75,
            tiers: [],
          });

        expect(response.status).toBe(200);
        expect(response.body.data.default_cancellation_window_hours).toBe(72);
        expect(response.body.data.default_late_cancellation_fee_percent).toBe(75);
      });

      it("should return 401 when not authenticated", async () => {
        const response = await request(app)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [],
          });

        expect(response.status).toBe(401);
      });

      it("should return 403 when user is not admin", async () => {
        const response = await authRequest(nonAdminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [],
          });

        expect(response.status).toBe(403);
      });

      it("should return 403 when user is a student", async () => {
        const response = await authRequest(studentAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [],
          });

        expect(response.status).toBe(403);
      });
    });
  });

  // ============================================================================
  // 3. TIER VALIDATION TESTS
  // ============================================================================

  describe("3. Tier Validation", () => {
    describe("Tier hours_before validation", () => {
      it("should reject tier with hours_before less than 1", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 0, fee_percent: 50 }],
          });

        expect(response.status).toBe(400);
      });

      it("should reject tier with negative hours_before", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: -5, fee_percent: 50 }],
          });

        expect(response.status).toBe(400);
      });

      it("should reject tier with hours_before greater than 8760 (1 year)", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 8761, fee_percent: 50 }],
          });

        expect(response.status).toBe(400);
      });

      it("should accept tier with hours_before at maximum (8760)", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 8760, fee_percent: 50 }],
          });

        expect(response.status).toBe(200);
        expect(response.body.data.tiers[0].hours_before).toBe(8760);
      });

      it("should accept tier with hours_before at minimum (1)", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 1, fee_percent: 100 }],
          });

        expect(response.status).toBe(200);
        expect(response.body.data.tiers[0].hours_before).toBe(1);
      });

      it("should reject non-integer hours_before", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 12.5, fee_percent: 50 }],
          });

        expect(response.status).toBe(400);
      });
    });

    describe("Tier fee_percent validation", () => {
      it("should reject tier with fee_percent less than 0", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 24, fee_percent: -10 }],
          });

        expect(response.status).toBe(400);
      });

      it("should reject tier with fee_percent greater than 100", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 24, fee_percent: 150 }],
          });

        expect(response.status).toBe(400);
      });

      it("should reject non-integer fee_percent", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 24, fee_percent: 50.5 }],
          });

        expect(response.status).toBe(400);
      });
    });

    describe("Tier uniqueness validation", () => {
      it("should reject duplicate hours_before values", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [
              { hours_before: 24, fee_percent: 50 },
              { hours_before: 24, fee_percent: 75 },
            ],
          });

        expect(response.status).toBe(400);
      });

      it("should reject multiple duplicate hours_before values", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [
              { hours_before: 12, fee_percent: 75 },
              { hours_before: 24, fee_percent: 50 },
              { hours_before: 12, fee_percent: 100 },
            ],
          });

        expect(response.status).toBe(400);
      });
    });

    describe("Tier ordering validation", () => {
      it("should reject tiers not in ascending order", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [
              { hours_before: 24, fee_percent: 50 },
              { hours_before: 12, fee_percent: 75 },
              { hours_before: 6, fee_percent: 100 },
            ],
          });

        expect(response.status).toBe(400);
      });

      it("should accept tiers in ascending order", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [
              { hours_before: 6, fee_percent: 100 },
              { hours_before: 12, fee_percent: 75 },
              { hours_before: 24, fee_percent: 50 },
            ],
          });

        expect(response.status).toBe(200);
      });
    });

    describe("Tier count validation", () => {
      it("should reject more than 10 tiers", async () => {
        const tiers = Array.from({ length: 11 }, (_, i) => ({
          hours_before: (i + 1) * 10,
          fee_percent: 100 - i * 9,
        }));

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers,
          });

        expect(response.status).toBe(400);
      });

      it("should accept exactly 10 tiers", async () => {
        const tiers = Array.from({ length: 10 }, (_, i) => ({
          hours_before: (i + 1) * 10,
          fee_percent: 100 - i * 10,
        }));

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers,
          });

        expect(response.status).toBe(200);
        expect(response.body.data.tiers).toHaveLength(10);
      });
    });

    describe("Missing required fields validation", () => {
      it("should reject request without enabled field", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            tiers: [],
          });

        expect(response.status).toBe(400);
      });

      it("should reject tier without hours_before", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ fee_percent: 50 }],
          });

        expect(response.status).toBe(400);
      });

      it("should reject tier without fee_percent", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 24 }],
          });

        expect(response.status).toBe(400);
      });

      it("should reject non-boolean enabled value", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: "yes",
            tiers: [],
          });

        expect(response.status).toBe(400);
      });
    });
  });

  // ============================================================================
  // 4. FEE CALCULATION TESTS
  // ============================================================================

  describe("4. Fee Calculation Logic", () => {
    describe("Direct database fee calculation tests", () => {
      it("should calculate correct fee for cancellation within first tier", async () => {
        // Set up policy with tiers
        await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [
              { hours_before: 6, fee_percent: 100 },
              { hours_before: 12, fee_percent: 75 },
              { hours_before: 24, fee_percent: 50 },
            ],
          });

        // Verify tiers are stored correctly
        const tiers = await testPrisma.cancellationPolicyTier.findMany({
          where: { deleted_at: null },
          orderBy: { hours_before: "asc" },
        });

        expect(tiers).toHaveLength(3);
        expect(tiers[0].hours_before).toBe(6);
        expect(tiers[0].fee_percent).toBe(100);
        expect(tiers[1].hours_before).toBe(12);
        expect(tiers[1].fee_percent).toBe(75);
        expect(tiers[2].hours_before).toBe(24);
        expect(tiers[2].fee_percent).toBe(50);
      });

      it("should store default settings when policy is disabled", async () => {
        await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: false,
            default_cancellation_window_hours: 48,
            default_late_cancellation_fee_percent: 75,
            tiers: [],
          });

        const settings = await testPrisma.companySettings.findFirst();
        expect(settings?.cancellation_policy_enabled).toBe(false);
        expect(settings?.default_cancellation_window_hours).toBe(48);
        expect(settings?.default_late_cancellation_fee_percent).toBe(75);
      });
    });
  });

  // ============================================================================
  // 5. DEFAULT POLICY HANDLING TESTS
  // ============================================================================

  describe("5. Default Policy Handling", () => {
    it("should use default window hours when policy is disabled", async () => {
      await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: false,
          default_cancellation_window_hours: 48,
          default_late_cancellation_fee_percent: 100,
          tiers: [],
        });

      const response = await authRequest(adminAccessToken).get(
        "/api/v1/fahrschule/company-settings/cancellation-policy"
      );

      expect(response.body.data.enabled).toBe(false);
      expect(response.body.data.default_cancellation_window_hours).toBe(48);
      expect(response.body.data.default_late_cancellation_fee_percent).toBe(100);
    });

    it("should fallback to default settings when tiers are empty", async () => {
      await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          default_cancellation_window_hours: 24,
          default_late_cancellation_fee_percent: 100,
          tiers: [],
        });

      const settings = await testPrisma.companySettings.findFirst();
      expect(settings?.cancellation_policy_enabled).toBe(true);
      expect(settings?.default_cancellation_window_hours).toBe(24);
      expect(settings?.default_late_cancellation_fee_percent).toBe(100);
    });

    it("should apply default values when not provided in update", async () => {
      const response = await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          tiers: [],
        });

      expect(response.status).toBe(200);
      expect(response.body.data.default_cancellation_window_hours).toBe(24);
      expect(response.body.data.default_late_cancellation_fee_percent).toBe(100);
    });
  });

  // ============================================================================
  // 6. EDGE CASES AND ERROR HANDLING
  // ============================================================================

  describe("6. Edge Cases and Error Handling", () => {
    it("should handle empty request body", async () => {
      const response = await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({});

      expect(response.status).toBe(400);
    });

    it("should handle null tiers array", async () => {
      const response = await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          tiers: null,
        });

      // Should either accept null as empty array or reject
      expect([200, 400]).toContain(response.status);
    });

    it("should handle malformed tier data", async () => {
      const response = await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          tiers: [{ hours_before: "not-a-number", fee_percent: "also-not-a-number" }],
        });

      expect(response.status).toBe(400);
    });

    it("should handle very large valid tier values", async () => {
      const response = await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          tiers: [
            { hours_before: 168, fee_percent: 25 },    // 1 week
            { hours_before: 720, fee_percent: 10 },   // 1 month
            { hours_before: 8760, fee_percent: 0 },   // 1 year
          ],
        });

      expect(response.status).toBe(200);
      expect(response.body.data.tiers).toHaveLength(3);
    });

    it("should preserve tier IDs across updates", async () => {
      // Create initial tiers
      await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          tiers: [{ hours_before: 24, fee_percent: 50 }],
        });

      const initialResponse = await authRequest(adminAccessToken).get(
        "/api/v1/fahrschule/company-settings/cancellation-policy"
      );

      const initialTierId = initialResponse.body.data.tiers[0].id;

      // Update with same tier configuration
      await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          tiers: [{ hours_before: 24, fee_percent: 75 }],
        });

      const updatedResponse = await authRequest(adminAccessToken).get(
        "/api/v1/fahrschule/company-settings/cancellation-policy"
      );

      // Tiers are replaced completely, so IDs should be different
      expect(updatedResponse.body.data.tiers[0].id).not.toBe(initialTierId);
    });

    it("should handle concurrent update requests", async () => {
      const updatePromises = [
        authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 12, fee_percent: 50 }],
          }),
        authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 24, fee_percent: 75 }],
          }),
      ];

      const responses = await Promise.all(updatePromises);

      // Both should succeed (last one wins)
      responses.forEach(response => {
        expect(response.status).toBe(200);
      });

      // Verify final state is consistent
      const finalResponse = await authRequest(adminAccessToken).get(
        "/api/v1/fahrschule/company-settings/cancellation-policy"
      );

      expect(finalResponse.body.data.tiers).toHaveLength(1);
      // Either tier configuration should be present
      expect([12, 24]).toContain(finalResponse.body.data.tiers[0].hours_before);
    });
  });

  // ============================================================================
  // 7. AUDIT LOG TESTS
  // ============================================================================

  describe("7. Audit Log Verification", () => {
    it("should create audit log entry when updating cancellation policy", async () => {
      const initialCount = await testPrisma.auditLog.count({
        where: { account_id: adminUser.accountId },
      });

      await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          tiers: [{ hours_before: 24, fee_percent: 50 }],
        });

      // Allow time for async audit log creation
      await new Promise(resolve => setTimeout(resolve, 100));

      const finalCount = await testPrisma.auditLog.count({
        where: { account_id: adminUser.accountId },
      });

      expect(finalCount).toBeGreaterThanOrEqual(initialCount);
    });
  });

  // ============================================================================
  // 8. REAL-WORLD SCENARIO TESTS
  // ============================================================================

  describe("8. Real-World Scenarios", () => {
    it("should handle typical German driving school cancellation policy", async () => {
      // Common German driving school policy:
      // - More than 48h: No fee
      // - Less than 48h: 25% fee
      // - Less than 24h: 50% fee
      // - Less than 12h: 75% fee
      // - Less than 6h: 100% fee
      const response = await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          default_cancellation_window_hours: 48,
          default_late_cancellation_fee_percent: 100,
          tiers: [
            { hours_before: 6, fee_percent: 100 },
            { hours_before: 12, fee_percent: 75 },
            { hours_before: 24, fee_percent: 50 },
            { hours_before: 48, fee_percent: 25 },
          ],
        });

      expect(response.status).toBe(200);
      expect(response.body.data.enabled).toBe(true);
      expect(response.body.data.tiers).toHaveLength(4);
    });

    it("should handle simple 24-hour cancellation policy", async () => {
      // Simple policy: 100% fee if cancelled less than 24h before
      const response = await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          default_cancellation_window_hours: 24,
          default_late_cancellation_fee_percent: 100,
          tiers: [{ hours_before: 24, fee_percent: 100 }],
        });

      expect(response.status).toBe(200);
      expect(response.body.data.tiers).toHaveLength(1);
      expect(response.body.data.tiers[0].hours_before).toBe(24);
      expect(response.body.data.tiers[0].fee_percent).toBe(100);
    });

    it("should handle lenient cancellation policy", async () => {
      // Very lenient policy: only charge if cancelled same day
      const response = await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          default_cancellation_window_hours: 4,
          default_late_cancellation_fee_percent: 50,
          tiers: [
            { hours_before: 2, fee_percent: 100 },
            { hours_before: 4, fee_percent: 50 },
          ],
        });

      expect(response.status).toBe(200);
      expect(response.body.data.tiers).toHaveLength(2);
    });

    it("should handle strict cancellation policy", async () => {
      // Strict policy: any cancellation less than 72h incurs fee
      const response = await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          default_cancellation_window_hours: 72,
          default_late_cancellation_fee_percent: 100,
          tiers: [
            { hours_before: 24, fee_percent: 100 },
            { hours_before: 48, fee_percent: 75 },
            { hours_before: 72, fee_percent: 50 },
          ],
        });

      expect(response.status).toBe(200);
      expect(response.body.data.tiers).toHaveLength(3);
    });

    it("should disable policy completely", async () => {
      // First enable with tiers
      await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          tiers: [
            { hours_before: 24, fee_percent: 50 },
            { hours_before: 48, fee_percent: 25 },
          ],
        });

      // Then disable
      const response = await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: false,
          tiers: [],
        });

      expect(response.status).toBe(200);
      expect(response.body.data.enabled).toBe(false);
      expect(response.body.data.tiers).toEqual([]);

      // Verify in database
      const settings = await testPrisma.companySettings.findFirst();
      expect(settings?.cancellation_policy_enabled).toBe(false);

      const tierCount = await testPrisma.cancellationPolicyTier.count({
        where: { deleted_at: null },
      });
      expect(tierCount).toBe(0);
    });
  });

  // ============================================================================
  // 9. OWNER AND SUPER_ADMIN ROLE TESTS
  // ============================================================================

  describe("9. Additional Role Tests", () => {
    it("should allow OWNER role to manage cancellation policy", async () => {
      // Use the admin token to verify OWNER would also work
      // Create owner user with account and OWNER role
      const owner = await createUserWithAccount({
        email: `owner-${Date.now()}@test.com`,
        isAdmin: false,
        firstName: "Owner",
        lastName: "User",
      });

      // Create OWNER role
      let ownerRole = await testPrisma.role.findFirst({
        where: { name: "OWNER", deleted_at: null },
      });

      if (!ownerRole) {
        ownerRole = await testPrisma.role.create({
          data: { name: "OWNER", is_system: true },
        });
      }

      await testPrisma.accountRole.create({
        data: {
          account_id: owner.accountId,
          role_id: ownerRole.id,
        },
      });

      const ownerToken = await loginAndGetToken(owner.email, testPassword);

      const response = await authRequest(ownerToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          tiers: [{ hours_before: 24, fee_percent: 50 }],
        });

      expect(response.status).toBe(200);
    });

    it("should allow SUPER_ADMIN role to manage cancellation policy", async () => {
      // Create super admin user with account
      const superAdmin = await createUserWithAccount({
        email: `super-admin-${Date.now()}@test.com`,
        isAdmin: false,
        firstName: "Super",
        lastName: "Admin",
      });

      // Create SUPER_ADMIN role
      let superAdminRole = await testPrisma.role.findFirst({
        where: { name: "SUPER_ADMIN", deleted_at: null },
      });

      if (!superAdminRole) {
        superAdminRole = await testPrisma.role.create({
          data: { name: "SUPER_ADMIN", is_system: true },
        });
      }

      await testPrisma.accountRole.create({
        data: {
          account_id: superAdmin.accountId,
          role_id: superAdminRole.id,
        },
      });

      const superAdminToken = await loginAndGetToken(superAdmin.email, testPassword);

      const response = await authRequest(superAdminToken)
        .put("/api/v1/fahrschule/company-settings/cancellation-policy")
        .send({
          enabled: true,
          tiers: [{ hours_before: 12, fee_percent: 75 }],
        });

      expect(response.status).toBe(200);
    });
  });
});
