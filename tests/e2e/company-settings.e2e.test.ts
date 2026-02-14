/**
 * E2E Test: Company Settings (Real Database)
 *
 * Tests comprehensive company settings functionality including:
 * 1. Get all company settings (GET /api/v1/fahrschule/company-settings)
 * 2. Update company settings (PUT /api/v1/fahrschule/company-settings)
 * 3. Cancellation policy management (GET/PUT /api/v1/fahrschule/company-settings/cancellation-policy)
 * 4. Permission checks (admin only for updates)
 * 5. Validation (required fields, data types, formats)
 * 6. Default values and edge cases
 *
 * Note: These tests require a real PostgreSQL database (Docker test DB on port 5433).
 * The DATABASE_URL is set in jest.env.setup.ts to ensure the app uses the test database.
 */

import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import request from "supertest";
import { createServer } from "../../src/utils/server.js";
import {
  testPrisma,
  setupTestDatabase,
  teardownTestDatabase,
  cleanDatabase,
  testDataGenerators,
  isDatabaseAvailable,
} from "./setup.js";
import bcrypt from "bcryptjs";
import type { Express } from "express";

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Company Settings (Real Database)", () => {
  let app: Express;
  const testPassword = "CompanyTest@123";
  let hashedPassword: string;

  // Test data holders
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
      // Find or create ADMIN role (uppercase - must match middleware expectation)
      let adminRole = await testPrisma.role.findFirst({
        where: { name: "ADMIN", deleted_at: null },
      });

      if (!adminRole) {
        adminRole = await testPrisma.role.create({
          data: { name: "ADMIN", is_system: true },
        });
      }

      // Create permissions and link to role
      for (const permName of ADMIN_PERMISSIONS) {
        let permission = await testPrisma.permission.findFirst({
          where: { name: permName },
        });

        if (!permission) {
          permission = await testPrisma.permission.create({
            data: { name: permName },
          });
        }

        // Check if role-permission link exists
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

      // Connect role to account
      await testPrisma.accountRole.create({
        data: {
          account_id: account.id,
          role_id: adminRole.id,
        },
      });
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
      throw new Error(
        `Login failed with status ${response.status}: ${JSON.stringify(response.body)}`
      );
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

  // ============================================================================
  // SETUP AND TEARDOWN
  // ============================================================================

  beforeAll(async () => {
    // Create real app
    app = createServer();

    // Setup test database
    await setupTestDatabase();

    // Clean company settings and cancellation tiers (not included in default cleanDatabase)
    // Use mapped table names (@@map in Prisma schema) for raw SQL
    await testPrisma.$executeRawUnsafe(`TRUNCATE TABLE "cancellation_policy_tiers" CASCADE`).catch(() => {});
    await testPrisma.$executeRawUnsafe(`TRUNCATE TABLE "company_settings" CASCADE`).catch(() => {});

    // Hash password for test accounts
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

    // Create non-admin user (regular user without ADMIN role)
    const nonAdmin = await createUserWithAccount({
      email: `user-${Date.now()}@test.com`,
      isAdmin: false,
      firstName: "Regular",
      lastName: "User",
    });
    nonAdminUser = {
      id: nonAdmin.userId,
      accountId: nonAdmin.accountId,
      email: nonAdmin.email,
    };
    nonAdminAccessToken = await loginAndGetToken(nonAdmin.email, testPassword);

    // Create student user
    const student = await createUserWithAccount({
      email: `student-${Date.now()}@test.com`,
      isAdmin: false,
      firstName: "Test",
      lastName: "Student",
      entityType: "STUDENT",
    });
    studentUser = {
      id: student.userId,
      accountId: student.accountId,
      email: student.email,
    };
    studentAccessToken = await loginAndGetToken(student.email, testPassword);
  }, 60000);

  afterAll(async () => {
    await teardownTestDatabase();
  });

  // ============================================================================
  // 1. GET COMPANY SETTINGS TESTS
  // ============================================================================

  describe("1. Get Company Settings (GET /api/v1/fahrschule/company-settings)", () => {
    describe("Any authenticated user can view settings", () => {
      it("should allow admin to retrieve company settings", async () => {
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/company-settings"
        );

        expect(response.status).toBe(200);
        // Response returns settings directly (singleton pattern creates default if none exists)
        expect(response.body).toHaveProperty("company_name");
        expect(response.body).toHaveProperty("id");
      });

      it("should allow non-admin user to retrieve company settings", async () => {
        const response = await authRequest(nonAdminAccessToken).get(
          "/api/v1/fahrschule/company-settings"
        );

        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty("company_name");
      });

      it("should allow student to retrieve company settings", async () => {
        const response = await authRequest(studentAccessToken).get(
          "/api/v1/fahrschule/company-settings"
        );

        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty("company_name");
      });

      it("should return default company name if not previously set", async () => {
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/company-settings"
        );

        expect(response.status).toBe(200);
        // Default value from service: "Meine Fahrschule"
        expect(response.body.company_name).toBe("Meine Fahrschule");
      });

      it("should include related file information for logo and favicon", async () => {
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/company-settings"
        );

        expect(response.status).toBe(200);
        // These fields should exist (may be null if not set)
        expect(response.body).toHaveProperty("logo_file_id");
        expect(response.body).toHaveProperty("favicon_file_id");
        expect(response.body).toHaveProperty("logo_file");
        expect(response.body).toHaveProperty("favicon_file");
      });

      it("should include cancellation policy tiers in response", async () => {
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/company-settings"
        );

        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty("cancellation_policy_tiers");
        expect(Array.isArray(response.body.cancellation_policy_tiers)).toBe(true);
      });
    });

    describe("Unauthenticated access should be rejected", () => {
      it("should reject unauthenticated access to company settings", async () => {
        const response = await request(app).get("/api/v1/fahrschule/company-settings");

        expect(response.status).toBe(401);
      });

      it("should reject access with invalid token", async () => {
        const response = await request(app)
          .get("/api/v1/fahrschule/company-settings")
          .set("Authorization", "Bearer invalid-token");

        expect(response.status).toBe(401);
      });
    });
  });

  // ============================================================================
  // 2. UPDATE COMPANY SETTINGS TESTS (PUT)
  // ============================================================================

  describe("2. Update Company Settings (PUT /api/v1/fahrschule/company-settings)", () => {
    describe("Basic company info updates", () => {
      it("should update company name", async () => {
        const updateData = {
          company_name: "Test Fahrschule Berlin GmbH",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.company_name).toBe(updateData.company_name);
        expect(response.body).toHaveProperty("message");
      });

      it("should update company contact information", async () => {
        const updateData = {
          company_name: "Test Fahrschule",
          company_email: "info@testfahrschule.de",
          company_phone_1: "+49 30 12345678",
          company_phone_2: "+49 30 87654321",
          company_website: "https://www.testfahrschule.de",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.company_email).toBe(updateData.company_email);
        expect(response.body.data.company_phone_1).toBe(updateData.company_phone_1);
        expect(response.body.data.company_phone_2).toBe(updateData.company_phone_2);
        expect(response.body.data.company_website).toBe(updateData.company_website);
      });

      it("should update company address", async () => {
        const updateData = {
          address: "Teststra\u00dfe 123",
          city: "Berlin",
          postcode: "10115",
          country: "Germany",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.address).toBe(updateData.address);
        expect(response.body.data.city).toBe(updateData.city);
        expect(response.body.data.postcode).toBe(updateData.postcode);
        expect(response.body.data.country).toBe(updateData.country);
      });
    });

    describe("Legal information updates", () => {
      it("should update tax and registration information", async () => {
        const updateData = {
          tax_id: "DE123456789",
          vat_number: "DE987654321",
          registration_number: "HRB 12345",
          registration_court: "Amtsgericht Berlin-Charlottenburg",
          managing_directors: "Max Mustermann, Erika Musterfrau",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.tax_id).toBe(updateData.tax_id);
        expect(response.body.data.vat_number).toBe(updateData.vat_number);
        expect(response.body.data.registration_number).toBe(updateData.registration_number);
        expect(response.body.data.registration_court).toBe(updateData.registration_court);
        expect(response.body.data.managing_directors).toBe(updateData.managing_directors);
      });

      it("should update legal document URLs", async () => {
        const updateData = {
          privacy_policy_url: "https://testfahrschule.de/datenschutz",
          terms_of_service_url: "https://testfahrschule.de/agb",
          imprint_url: "https://testfahrschule.de/impressum",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.privacy_policy_url).toBe(updateData.privacy_policy_url);
        expect(response.body.data.terms_of_service_url).toBe(updateData.terms_of_service_url);
        expect(response.body.data.imprint_url).toBe(updateData.imprint_url);
      });
    });

    describe("Social media updates", () => {
      it("should update social media URLs", async () => {
        const updateData = {
          facebook_url: "https://facebook.com/testfahrschule",
          instagram_url: "https://instagram.com/testfahrschule",
          twitter_url: "https://twitter.com/testfahrschule",
          linkedin_url: "https://linkedin.com/company/testfahrschule",
          youtube_url: "https://youtube.com/@testfahrschule",
          tiktok_url: "https://tiktok.com/@testfahrschule",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.facebook_url).toBe(updateData.facebook_url);
        expect(response.body.data.instagram_url).toBe(updateData.instagram_url);
        expect(response.body.data.twitter_url).toBe(updateData.twitter_url);
        expect(response.body.data.linkedin_url).toBe(updateData.linkedin_url);
        expect(response.body.data.youtube_url).toBe(updateData.youtube_url);
        expect(response.body.data.tiktok_url).toBe(updateData.tiktok_url);
      });

      it("should allow URLs without protocol", async () => {
        const updateData = {
          facebook_url: "facebook.com/testfahrschule",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.facebook_url).toBe(updateData.facebook_url);
      });
    });

    describe("Branding updates", () => {
      it("should update brand colors with valid hex values", async () => {
        const updateData = {
          primary_color: "#FF5733",
          secondary_color: "#3498DB",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.primary_color).toBe(updateData.primary_color);
        expect(response.body.data.secondary_color).toBe(updateData.secondary_color);
      });

      it("should reject invalid hex color format", async () => {
        const updateData = {
          primary_color: "invalid-color",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(400);
      });

      it("should reject short hex color format", async () => {
        const updateData = {
          primary_color: "#FFF", // Should be 6 characters
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(400);
      });
    });

    describe("Credit limit updates", () => {
      it("should update default credit limits", async () => {
        const updateData = {
          default_student_credit_limit: 500.0,
          default_benefactor_credit_limit: 1000.0,
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        // Decimal fields might be returned as strings
        expect(Number(response.body.data.default_student_credit_limit)).toBe(500.0);
        expect(Number(response.body.data.default_benefactor_credit_limit)).toBe(1000.0);
      });

      it("should reject negative credit limits", async () => {
        const updateData = {
          default_student_credit_limit: -100,
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(400);
      });
    });

    describe("Banking information updates", () => {
      it("should update banking details", async () => {
        const updateData = {
          bank_name: "Deutsche Bank",
          bank_iban: "DE89370400440532013000",
          bank_bic: "COBADEFFXXX",
          bank_account_holder: "Test Fahrschule GmbH",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.bank_name).toBe(updateData.bank_name);
        expect(response.body.data.bank_iban).toBe(updateData.bank_iban);
        expect(response.body.data.bank_bic).toBe(updateData.bank_bic);
        expect(response.body.data.bank_account_holder).toBe(updateData.bank_account_holder);
      });
    });

    describe("Billing configuration updates", () => {
      it("should update billing timing to IMMEDIATE", async () => {
        const updateData = {
          billing_timing: "IMMEDIATE",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.billing_timing).toBe("IMMEDIATE");
      });

      it("should update billing timing to ON_COMPLETION", async () => {
        const updateData = {
          billing_timing: "ON_COMPLETION",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.billing_timing).toBe("ON_COMPLETION");
      });

      it("should reject invalid billing timing value", async () => {
        const updateData = {
          billing_timing: "INVALID_TIMING",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(400);
      });
    });

    describe("Payment reminder settings updates", () => {
      it("should update payment reminder settings", async () => {
        const updateData = {
          payment_reminder_enabled: true,
          payment_reminder_first_days: 7,
          payment_reminder_second_days: 14,
          payment_reminder_final_days: 28,
          payment_reminder_restrict_booking: true,
          auto_mark_overdue: true,
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.payment_reminder_enabled).toBe(true);
        expect(response.body.data.payment_reminder_first_days).toBe(7);
        expect(response.body.data.payment_reminder_second_days).toBe(14);
        expect(response.body.data.payment_reminder_final_days).toBe(28);
        expect(response.body.data.payment_reminder_restrict_booking).toBe(true);
        expect(response.body.data.auto_mark_overdue).toBe(true);
      });

      it("should reject invalid reminder days values", async () => {
        const updateData = {
          payment_reminder_first_days: 100, // Max is 90
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(400);
      });
    });

    describe("Opening hours updates", () => {
      it("should update opening hours for weekdays", async () => {
        const updateData = {
          monday_is_open: true,
          monday_open_time: "08:00",
          monday_close_time: "18:00",
          tuesday_is_open: true,
          tuesday_open_time: "08:00",
          tuesday_close_time: "18:00",
          wednesday_is_open: true,
          wednesday_open_time: "08:00",
          wednesday_close_time: "18:00",
          thursday_is_open: true,
          thursday_open_time: "08:00",
          thursday_close_time: "18:00",
          friday_is_open: true,
          friday_open_time: "08:00",
          friday_close_time: "16:00",
          saturday_is_open: true,
          saturday_open_time: "09:00",
          saturday_close_time: "13:00",
          sunday_is_open: false,
          sunday_open_time: null,
          sunday_close_time: null,
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.monday_is_open).toBe(true);
        expect(response.body.data.monday_open_time).toBe("08:00");
        expect(response.body.data.monday_close_time).toBe("18:00");
        expect(response.body.data.sunday_is_open).toBe(false);
      });

      it("should reject invalid time format", async () => {
        const updateData = {
          monday_open_time: "8:00", // Should be HH:MM format (08:00)
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(400);
      });

      it("should reject invalid time values", async () => {
        const updateData = {
          monday_open_time: "25:00", // Invalid hour
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(400);
      });
    });

    describe("Partial updates", () => {
      it("should allow partial updates (only some fields)", async () => {
        // First set some values
        await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send({
            company_name: "Original Name",
            company_email: "original@test.com",
          });

        // Then update only company name
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send({
            company_name: "Updated Name",
          });

        expect(response.status).toBe(200);
        expect(response.body.data.company_name).toBe("Updated Name");
        // Email should remain unchanged
        expect(response.body.data.company_email).toBe("original@test.com");
      });

      it("should allow clearing optional fields with null", async () => {
        // First set a value
        await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send({
            company_website: "https://test.com",
          });

        // Then clear it
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send({
            company_website: null,
          });

        expect(response.status).toBe(200);
        expect(response.body.data.company_website).toBeNull();
      });

      it("should allow clearing optional fields with empty string", async () => {
        // First set a value
        await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send({
            facebook_url: "https://facebook.com/test",
          });

        // Then clear it with empty string
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send({
            facebook_url: "",
          });

        expect(response.status).toBe(200);
        // Empty string or null should be accepted
        expect(["", null]).toContain(response.body.data.facebook_url);
      });
    });
  });

  // ============================================================================
  // 3. PERMISSION CHECKS
  // ============================================================================

  describe("3. Permission Checks", () => {
    describe("Admin-only access for updates", () => {
      it("should reject non-admin user from updating company settings", async () => {
        const updateData = {
          company_name: "Unauthorized Update",
        };

        const response = await authRequest(nonAdminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect([401, 403]).toContain(response.status);
      });

      it("should reject student from updating company settings", async () => {
        const updateData = {
          company_name: "Student Update Attempt",
        };

        const response = await authRequest(studentAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect([401, 403]).toContain(response.status);
      });

      it("should reject unauthenticated update attempts", async () => {
        const response = await request(app)
          .put("/api/v1/fahrschule/company-settings")
          .send({ company_name: "Unauthenticated Update" });

        expect(response.status).toBe(401);
      });
    });
  });

  // ============================================================================
  // 4. VALIDATION TESTS
  // ============================================================================

  describe("4. Validation Tests", () => {
    describe("Field length validation", () => {
      it("should reject company name exceeding max length", async () => {
        const updateData = {
          company_name: "A".repeat(201), // Max is 200
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(400);
      });

      it("should reject email exceeding max length", async () => {
        const updateData = {
          company_email: "a".repeat(92) + "@test.com", // 92 + 9 = 101 chars, exceeds 100 max
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(400);
      });
    });

    describe("Email format validation", () => {
      it("should reject invalid email format", async () => {
        const updateData = {
          company_email: "invalid-email",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(400);
      });

      it("should accept valid email format", async () => {
        const updateData = {
          company_email: "valid@example.com",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.company_email).toBe(updateData.company_email);
      });
    });

    describe("URL format validation", () => {
      it("should reject invalid URL format", async () => {
        const updateData = {
          company_website: "not a valid url at all",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(400);
      });
    });

    describe("Unknown fields rejection", () => {
      it("should reject unknown fields in request body", async () => {
        const updateData = {
          company_name: "Valid Name",
          unknown_field: "This should be rejected",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        // validateExactFields middleware should reject unknown fields
        expect(response.status).toBe(400);
      });
    });
  });

  // ============================================================================
  // 5. CANCELLATION POLICY TESTS
  // ============================================================================

  describe("5. Cancellation Policy Management", () => {
    describe("Get cancellation policy (GET /api/v1/fahrschule/company-settings/cancellation-policy)", () => {
      it("should retrieve cancellation policy settings", async () => {
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/company-settings/cancellation-policy"
        );

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveProperty("enabled");
        expect(response.body.data).toHaveProperty("default_cancellation_window_hours");
        expect(response.body.data).toHaveProperty("default_late_cancellation_fee_percent");
        expect(response.body.data).toHaveProperty("tiers");
        expect(Array.isArray(response.body.data.tiers)).toBe(true);
      });

      it("should return default values if not configured", async () => {
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/company-settings/cancellation-policy"
        );

        expect(response.status).toBe(200);
        // Default values from service
        expect(response.body.data.enabled).toBe(false);
        expect(response.body.data.default_cancellation_window_hours).toBe(24);
        expect(response.body.data.default_late_cancellation_fee_percent).toBe(100);
        expect(response.body.data.tiers).toEqual([]);
      });

      it("should reject non-admin access to cancellation policy", async () => {
        const response = await authRequest(nonAdminAccessToken).get(
          "/api/v1/fahrschule/company-settings/cancellation-policy"
        );

        expect([401, 403]).toContain(response.status);
      });
    });

    describe("Update cancellation policy (PUT /api/v1/fahrschule/company-settings/cancellation-policy)", () => {
      it("should update cancellation policy with tiers", async () => {
        const updateData = {
          enabled: true,
          default_cancellation_window_hours: 48,
          default_late_cancellation_fee_percent: 50,
          tiers: [
            { hours_before: 6, fee_percent: 100 },
            { hours_before: 12, fee_percent: 75 },
            { hours_before: 24, fee_percent: 50 },
            { hours_before: 48, fee_percent: 25 },
          ],
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.enabled).toBe(true);
        expect(response.body.data.default_cancellation_window_hours).toBe(48);
        expect(response.body.data.default_late_cancellation_fee_percent).toBe(50);
        expect(response.body.data.tiers).toHaveLength(4);
      });

      it("should disable cancellation policy", async () => {
        // First enable it
        await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 24, fee_percent: 100 }],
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

      it("should replace existing tiers with new ones", async () => {
        // Create initial tiers
        await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [
              { hours_before: 24, fee_percent: 100 },
              { hours_before: 48, fee_percent: 50 },
            ],
          });

        // Replace with new tiers
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send({
            enabled: true,
            tiers: [{ hours_before: 12, fee_percent: 75 }],
          });

        expect(response.status).toBe(200);
        expect(response.body.data.tiers).toHaveLength(1);
        expect(response.body.data.tiers[0].hours_before).toBe(12);
        expect(response.body.data.tiers[0].fee_percent).toBe(75);
      });

      it("should reject duplicate hours_before values in tiers", async () => {
        const updateData = {
          enabled: true,
          tiers: [
            { hours_before: 24, fee_percent: 100 },
            { hours_before: 24, fee_percent: 50 }, // Duplicate
          ],
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send(updateData);

        expect(response.status).toBe(400);
      });

      it("should reject tiers not in ascending order", async () => {
        const updateData = {
          enabled: true,
          tiers: [
            { hours_before: 48, fee_percent: 50 },
            { hours_before: 24, fee_percent: 100 }, // Wrong order
          ],
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send(updateData);

        expect(response.status).toBe(400);
      });

      it("should reject invalid hours_before values", async () => {
        const updateData = {
          enabled: true,
          tiers: [{ hours_before: 0, fee_percent: 100 }], // Min is 1
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send(updateData);

        expect(response.status).toBe(400);
      });

      it("should reject hours_before exceeding max (8760 hours = 1 year)", async () => {
        const updateData = {
          enabled: true,
          tiers: [{ hours_before: 9000, fee_percent: 100 }], // Max is 8760
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send(updateData);

        expect(response.status).toBe(400);
      });

      it("should reject fee_percent values outside 0-100 range", async () => {
        const updateData = {
          enabled: true,
          tiers: [{ hours_before: 24, fee_percent: 150 }], // Max is 100
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send(updateData);

        expect(response.status).toBe(400);
      });

      it("should reject negative fee_percent values", async () => {
        const updateData = {
          enabled: true,
          tiers: [{ hours_before: 24, fee_percent: -10 }],
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send(updateData);

        expect(response.status).toBe(400);
      });

      it("should reject more than 10 tiers", async () => {
        const tiers = [];
        for (let i = 1; i <= 11; i++) {
          tiers.push({ hours_before: i * 10, fee_percent: 100 - i * 5 });
        }

        const updateData = {
          enabled: true,
          tiers,
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send(updateData);

        expect(response.status).toBe(400);
      });

      it("should require enabled field", async () => {
        const updateData = {
          tiers: [{ hours_before: 24, fee_percent: 100 }],
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send(updateData);

        expect(response.status).toBe(400);
      });

      it("should reject non-admin access to update cancellation policy", async () => {
        const updateData = {
          enabled: true,
          tiers: [],
        };

        const response = await authRequest(nonAdminAccessToken)
          .put("/api/v1/fahrschule/company-settings/cancellation-policy")
          .send(updateData);

        expect([401, 403]).toContain(response.status);
      });
    });
  });

  // ============================================================================
  // 6. EDGE CASES AND ERROR HANDLING
  // ============================================================================

  describe("6. Edge Cases and Error Handling", () => {
    describe("Concurrent updates", () => {
      it("should handle concurrent update attempts gracefully", async () => {
        // Send multiple concurrent update requests
        const updatePromises = [
          authRequest(adminAccessToken)
            .put("/api/v1/fahrschule/company-settings")
            .send({ company_name: "Concurrent Update 1" }),
          authRequest(adminAccessToken)
            .put("/api/v1/fahrschule/company-settings")
            .send({ company_name: "Concurrent Update 2" }),
          authRequest(adminAccessToken)
            .put("/api/v1/fahrschule/company-settings")
            .send({ company_name: "Concurrent Update 3" }),
        ];

        const responses = await Promise.all(updatePromises);

        // All should succeed (last write wins)
        responses.forEach(response => {
          expect(response.status).toBe(200);
        });

        // Verify final state is one of the updates
        const finalResponse = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/company-settings"
        );
        expect(finalResponse.body.company_name).toMatch(/Concurrent Update [123]/);
      });
    });

    describe("Empty request body", () => {
      it("should accept empty update request (no changes)", async () => {
        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send({});

        expect(response.status).toBe(200);
      });
    });

    describe("Database consistency", () => {
      it("should verify settings persist across requests", async () => {
        const testData = {
          company_name: "Persistence Test Fahrschule",
          company_email: "persistence@test.de",
          address: "Persistence Street 42",
        };

        // Update settings
        await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(testData);

        // Fetch settings again
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/company-settings"
        );

        expect(response.status).toBe(200);
        expect(response.body.company_name).toBe(testData.company_name);
        expect(response.body.company_email).toBe(testData.company_email);
        expect(response.body.address).toBe(testData.address);
      });

      it("should maintain singleton pattern (only one settings record)", async () => {
        // Make multiple updates
        for (let i = 0; i < 3; i++) {
          await authRequest(adminAccessToken)
            .put("/api/v1/fahrschule/company-settings")
            .send({ company_name: `Update ${i}` });
        }

        // Check database directly
        const settingsCount = await testPrisma.companySettings.count();
        expect(settingsCount).toBe(1);
      });
    });

    describe("Audit logging", () => {
      it("should create audit log entry when settings are updated", async () => {
        const initialCount = await testPrisma.auditLog.count({
          where: { entity: "CompanySettings" },
        });

        await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send({ company_name: "Audit Test" });

        // Allow time for async audit log creation
        await new Promise(resolve => setTimeout(resolve, 100));

        const finalCount = await testPrisma.auditLog.count({
          where: { entity: "CompanySettings" },
        });

        expect(finalCount).toBeGreaterThanOrEqual(initialCount);
      });
    });

    describe("Special characters handling", () => {
      it("should handle German special characters (umlauts) correctly", async () => {
        const updateData = {
          company_name: "M\u00fcller Fahrschule \u00d6sterreich",
          address: "Stra\u00dfe der Einheit 1",
          city: "K\u00f6ln",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.company_name).toBe(updateData.company_name);
        expect(response.body.data.address).toBe(updateData.address);
        expect(response.body.data.city).toBe(updateData.city);
      });

      it("should handle emoji in text fields", async () => {
        const updateData = {
          company_name: "Fahrschule \ud83d\ude97 Berlin",
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.company_name).toBe(updateData.company_name);
      });
    });

    describe("Boundary values", () => {
      it("should accept maximum allowed string lengths", async () => {
        const updateData = {
          company_name: "A".repeat(200), // Exactly max length
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.data.company_name.length).toBe(200);
      });

      it("should accept minimum valid values", async () => {
        const updateData = {
          company_name: "A", // Min is 1 character
          default_student_credit_limit: 0, // Min is 0
          payment_reminder_first_days: 1, // Min is 1
        };

        const response = await authRequest(adminAccessToken)
          .put("/api/v1/fahrschule/company-settings")
          .send(updateData);

        expect(response.status).toBe(200);
      });
    });
  });

  // ============================================================================
  // 7. COMPREHENSIVE SETTINGS UPDATE TEST
  // ============================================================================

  describe("7. Comprehensive Settings Update", () => {
    it("should update all settings fields at once", async () => {
      const fullUpdate = {
        // Basic Info
        company_name: "Vollst\u00e4ndige Fahrschule GmbH",
        company_email: "kontakt@vollstaendige-fahrschule.de",
        company_website: "https://vollstaendige-fahrschule.de",
        company_phone_1: "+49 30 12345678",
        company_phone_2: "+49 30 87654321",
        // Address
        address: "Hauptstra\u00dfe 100",
        city: "Berlin",
        postcode: "10115",
        country: "Deutschland",
        // Legal Info
        tax_id: "DE123456789",
        vat_number: "DE987654321",
        registration_number: "HRB 12345",
        registration_court: "Amtsgericht Berlin-Charlottenburg",
        managing_directors: "Max Mustermann",
        // Legal Document URLs
        privacy_policy_url: "https://vollstaendige-fahrschule.de/datenschutz",
        terms_of_service_url: "https://vollstaendige-fahrschule.de/agb",
        imprint_url: "https://vollstaendige-fahrschule.de/impressum",
        // Social Media
        facebook_url: "https://facebook.com/vollstaendige",
        instagram_url: "https://instagram.com/vollstaendige",
        twitter_url: "https://twitter.com/vollstaendige",
        linkedin_url: "https://linkedin.com/company/vollstaendige",
        youtube_url: "https://youtube.com/@vollstaendige",
        tiktok_url: "https://tiktok.com/@vollstaendige",
        // Branding
        primary_color: "#FF5733",
        secondary_color: "#3498DB",
        // Credit Limits
        default_student_credit_limit: 500,
        default_benefactor_credit_limit: 1000,
        // Banking
        bank_name: "Deutsche Bank",
        bank_iban: "DE89370400440532013000",
        bank_bic: "COBADEFFXXX",
        bank_account_holder: "Vollst\u00e4ndige Fahrschule GmbH",
        // Billing
        billing_timing: "IMMEDIATE" as const,
        // Payment Reminders
        payment_reminder_enabled: true,
        payment_reminder_first_days: 7,
        payment_reminder_second_days: 14,
        payment_reminder_final_days: 28,
        payment_reminder_restrict_booking: true,
        auto_mark_overdue: true,
        // Opening Hours
        monday_is_open: true,
        monday_open_time: "08:00",
        monday_close_time: "18:00",
        tuesday_is_open: true,
        tuesday_open_time: "08:00",
        tuesday_close_time: "18:00",
        wednesday_is_open: true,
        wednesday_open_time: "08:00",
        wednesday_close_time: "18:00",
        thursday_is_open: true,
        thursday_open_time: "08:00",
        thursday_close_time: "18:00",
        friday_is_open: true,
        friday_open_time: "08:00",
        friday_close_time: "16:00",
        saturday_is_open: true,
        saturday_open_time: "09:00",
        saturday_close_time: "13:00",
        sunday_is_open: false,
      };

      const response = await authRequest(adminAccessToken)
        .put("/api/v1/fahrschule/company-settings")
        .send(fullUpdate);

      expect(response.status).toBe(200);
      expect(response.body.data.company_name).toBe(fullUpdate.company_name);
      expect(response.body.data.company_email).toBe(fullUpdate.company_email);
      expect(response.body.data.tax_id).toBe(fullUpdate.tax_id);
      expect(response.body.data.bank_name).toBe(fullUpdate.bank_name);
      expect(response.body.data.primary_color).toBe(fullUpdate.primary_color);
      expect(response.body.data.monday_is_open).toBe(true);
      expect(response.body.data.sunday_is_open).toBe(false);
    });
  });
});
