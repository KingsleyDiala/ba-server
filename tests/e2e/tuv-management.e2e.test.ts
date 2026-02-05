/**
 * E2E Test: TUV (Vehicle Inspection Center) Management
 *
 * Comprehensive tests for TUV (TUV - Technischer Uberwachungsverein) management functionality
 * in a German driving school context. TUV centers are inspection facilities where
 * vehicles undergo mandatory safety inspections.
 *
 * In the German driving school system, TUV records represent:
 * - TUV inspection centers/offices (locations)
 * - These centers are linked to test planners (TestPlanner)
 * - Students can be associated with specific TUV centers for their practical exams
 *
 * Test scenarios:
 * 1. TUV center CRUD operations (create, read, update, soft delete)
 * 2. TUV center data validation
 * 3. List TUV centers with proper filtering of deleted records
 * 4. Permission checks (requires UPDATE_VEHICLES/READ_VEHICLES)
 * 5. Error handling and edge cases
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

describeIfDb("E2E: TUV (Vehicle Inspection Center) Management (Real Database)", () => {
  let app: Express;
  const testPassword = "Test@Password123";
  let hashedPassword: string;

  // Test fixtures
  interface TestAccount {
    id: string;
    email: string;
    accessToken: string;
    refreshToken?: string;
  }

  let adminAccount: TestAccount;
  let regularAccount: TestAccount;
  let readOnlyAccount: TestAccount;

  /**
   * Generate unique TUV center data for testing
   */
  const generateTuvData = (
    overrides: Partial<{
      name: string;
      city: string;
      postcode: string;
      description: string;
      address: string;
      is_active: boolean;
      country: string;
    }> = {}
  ) => ({
    name:
      overrides.name ||
      `TUV Center ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    city: overrides.city || "Berlin",
    postcode: overrides.postcode || "10115",
    description: overrides.description || "Vehicle inspection center",
    address: overrides.address || "Hauptstrasse 123",
    is_active: overrides.is_active ?? true,
    country: overrides.country || "Germany",
  });

  /**
   * Create a TUV center directly in the database for testing
   */
  const createTuvInDb = async (
    data: Partial<{
      name: string;
      city: string;
      postcode: string;
      description: string;
      address: string;
      is_active: boolean;
      country: string;
      deleted_at: Date | null;
    }> = {}
  ) => {
    const tuvData = generateTuvData(data);
    const tuvId = `TUV${Date.now().toString().slice(-5)}${Math.floor(Math.random() * 100)}`;

    const tuv = await testPrisma.tuv.create({
      data: {
        id: tuvId,
        name: tuvData.name,
        city: tuvData.city,
        postcode: tuvData.postcode,
        description: tuvData.description,
        address: tuvData.address,
        is_active: data.is_active ?? true,
        country: tuvData.country,
        deleted_at: data.deleted_at ?? null,
      },
    });

    return tuv;
  };

  /**
   * Create a user with account and proper roles/permissions
   */
  const createUserWithAccountAndRoles = async (
    overrides: Partial<{
      email: string;
      isAdmin: boolean;
      readOnly: boolean;
      permissions: string[];
    }> = {}
  ) => {
    const email = overrides.email || testDataGenerators.email();

    // Create user
    const user = await testPrisma.user.create({
      data: {
        first_name: "Test",
        last_name: "User",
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

    // Get or create appropriate role with permissions
    let roleName = overrides.isAdmin ? "ADMIN" : overrides.readOnly ? "VIEWER" : "USER";
    let role = await testPrisma.role.findFirst({
      where: { name: roleName },
    });

    if (!role) {
      role = await testPrisma.role.create({
        data: {
          name: roleName,
          description: `${roleName} role for testing`,
        },
      });
    }

    // Determine permissions based on role type
    let permissionsToAdd: string[] = [];
    if (overrides.isAdmin) {
      permissionsToAdd = [
        "READ_VEHICLES",
        "CREATE_VEHICLES",
        "UPDATE_VEHICLES",
        "DELETE_VEHICLES",
        "READ_STUDENTS",
        "UPDATE_STUDENTS",
      ];
    } else if (overrides.readOnly) {
      permissionsToAdd = ["READ_VEHICLES"];
    }

    // Create permissions for TUV management
    for (const permName of permissionsToAdd) {
      let permission = await testPrisma.permission.findFirst({
        where: { name: permName },
      });

      if (!permission) {
        permission = await testPrisma.permission.create({
          data: {
            name: permName,
            description: `Permission to ${permName.toLowerCase().replace(/_/g, " ")}`,
          },
        });
      }

      // Connect permission to role if not already connected via RolePermission junction table
      const existingLink = await testPrisma.rolePermission.findFirst({
        where: {
          role_id: role.id,
          permission_id: permission.id,
        },
      });

      if (!existingLink) {
        await testPrisma.rolePermission.create({
          data: {
            role_id: role.id,
            permission_id: permission.id,
          },
        });
      }
    }

    // Connect role to account
    await testPrisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: role.id,
      },
    });

    // Login to get tokens - use X-Client-Type: mobile to get tokens in response body
    const loginResponse = await request(app)
      .post("/api/v1/accounts/login")
      .set("X-Client-Type", "mobile")
      .send({
        email,
        password: testPassword,
      });

    // For mobile clients, tokens are in the response body
    let accessToken = "";
    if (loginResponse.body?.data?.tokens?.accessToken) {
      accessToken = loginResponse.body.data.tokens.accessToken;
    }

    // Fallback: Extract from cookies if mobile token extraction failed
    if (!accessToken) {
      const cookies = loginResponse.headers["set-cookie"];
      if (cookies) {
        const accessTokenCookie = Array.isArray(cookies)
          ? cookies.find((c: string) => c.startsWith("accessToken="))
          : cookies.startsWith("accessToken=")
            ? cookies
            : undefined;
        if (accessTokenCookie) {
          accessToken = accessTokenCookie.split(";")[0].replace("accessToken=", "");
        }
      }
    }

    // Debug logging if token extraction fails
    if (!accessToken) {
      console.error("Token extraction failed for", email);
      console.error("Login status:", loginResponse.status);
      console.error("Login body:", JSON.stringify(loginResponse.body, null, 2));
    }

    return {
      id: account.id,
      email,
      accessToken,
      user,
      account,
    };
  };

  /**
   * Make authenticated request helper
   */
  const authRequest = (token: string) => ({
    get: (url: string) => request(app).get(url).set("Authorization", `Bearer ${token}`),
    post: (url: string) => request(app).post(url).set("Authorization", `Bearer ${token}`),
    patch: (url: string) => request(app).patch(url).set("Authorization", `Bearer ${token}`),
    delete: (url: string) => request(app).delete(url).set("Authorization", `Bearer ${token}`),
  });

  beforeAll(async () => {
    // Create real app
    app = createServer();

    // Setup test database
    await setupTestDatabase();

    // Hash password for test accounts
    hashedPassword = await bcrypt.hash(testPassword, 10);

    // Create admin and regular user accounts
    adminAccount = await createUserWithAccountAndRoles({ isAdmin: true });
    regularAccount = await createUserWithAccountAndRoles({ isAdmin: false });
    readOnlyAccount = await createUserWithAccountAndRoles({ readOnly: true });
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    // Clean TUV records before each test
    // Keep users, accounts, roles, and permissions
    await testPrisma.tuv.deleteMany({});
  });

  // ============================================
  // SECTION 1: TUV Center CRUD Operations
  // ============================================

  describe("TUV Center CRUD Operations", () => {
    describe("POST /api/v1/fahrschule/tuvs - Create TUV Center", () => {
      it("should create a TUV center with all required fields", async () => {
        const tuvData = generateTuvData();

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect(response.status).toBe(201);
        expect(response.body).toHaveProperty("id");
        expect(response.body.name).toBe(tuvData.name);
        expect(response.body.city).toBe(tuvData.city);
        expect(response.body.postcode).toBe(tuvData.postcode);
        expect(response.body.address).toBe(tuvData.address);
        expect(response.body.country).toBe(tuvData.country);

        // Verify in database
        const dbTuv = await testPrisma.tuv.findUnique({
          where: { id: response.body.id },
        });
        expect(dbTuv).not.toBeNull();
        expect(dbTuv?.name).toBe(tuvData.name);
        expect(dbTuv?.is_active).toBe(true);
      });

      it("should create a TUV center with optional description", async () => {
        const tuvData = {
          ...generateTuvData(),
          description: "Main TUV inspection center in Berlin - Full service facility",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect(response.status).toBe(201);
        expect(response.body.description).toBe(tuvData.description);

        // Verify in database
        const dbTuv = await testPrisma.tuv.findUnique({
          where: { id: response.body.id },
        });
        expect(dbTuv?.description).toBe(tuvData.description);
      });

      it("should create a TUV center with is_active set to false", async () => {
        const tuvData = {
          ...generateTuvData(),
          is_active: false,
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect(response.status).toBe(201);
        expect(response.body.is_active).toBe(false);
      });

      it("should create multiple TUV centers in different cities", async () => {
        const berlinTuv = {
          ...generateTuvData({ city: "Berlin", postcode: "10115" }),
          name: `TUV Berlin ${Date.now()}`,
        };
        const munichTuv = {
          ...generateTuvData({ city: "Munich", postcode: "80331" }),
          name: `TUV Munich ${Date.now()}`,
        };

        const berlinResponse = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(berlinTuv);
        const munichResponse = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(munichTuv);

        expect(berlinResponse.status).toBe(201);
        expect(munichResponse.status).toBe(201);
        expect(berlinResponse.body.city).toBe("Berlin");
        expect(munichResponse.body.city).toBe("Munich");
      });
    });

    describe("GET /api/v1/fahrschule/tuvs - List TUV Centers", () => {
      it("should return all active TUV centers", async () => {
        // Create multiple TUV centers
        await createTuvInDb({ name: "TUV Center A" });
        await createTuvInDb({ name: "TUV Center B" });
        await createTuvInDb({ name: "TUV Center C" });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/tuvs"
        );

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
        expect(response.body.length).toBeGreaterThanOrEqual(3);
      });

      it("should not return soft-deleted TUV centers", async () => {
        // Create active and deleted TUV centers
        const activeTuv = await createTuvInDb({ name: "Active TUV Center" });
        await createTuvInDb({
          name: "Deleted TUV Center",
          deleted_at: new Date(),
        });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/tuvs"
        );

        expect(response.status).toBe(200);
        const tuvIds = response.body.map((t: any) => t.id);
        expect(tuvIds).toContain(activeTuv.id);
        // The deleted TUV should not be in the list
        const deletedTuvs = response.body.filter((t: any) => t.name === "Deleted TUV Center");
        expect(deletedTuvs.length).toBe(0);
      });

      it("should return both active and inactive TUV centers (not deleted)", async () => {
        await createTuvInDb({ name: "Active TUV", is_active: true });
        await createTuvInDb({ name: "Inactive TUV", is_active: false });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/tuvs"
        );

        expect(response.status).toBe(200);
        const names = response.body.map((t: any) => t.name);
        expect(names).toContain("Active TUV");
        expect(names).toContain("Inactive TUV");
      });

      it("should return empty array when no TUV centers exist", async () => {
        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/tuvs"
        );

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
        expect(response.body.length).toBe(0);
      });
    });

    describe("GET /api/v1/fahrschule/tuvs/tuv?id=:id - Get Single TUV Center", () => {
      it("should return a specific TUV center by ID", async () => {
        const tuv = await createTuvInDb();

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/tuvs/tuv?id=${tuv.id}`
        );

        expect(response.status).toBe(200);
        expect(response.body.id).toBe(tuv.id);
        expect(response.body.name).toBe(tuv.name);
        expect(response.body.city).toBe(tuv.city);
        expect(response.body.address).toBe(tuv.address);
      });

      it("should return TUV center with all fields populated", async () => {
        const tuv = await createTuvInDb({
          description: "Full service TUV center",
          is_active: true,
        });

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/tuvs/tuv?id=${tuv.id}`
        );

        expect(response.status).toBe(200);
        expect(response.body.description).toBe("Full service TUV center");
        expect(response.body.is_active).toBe(true);
        expect(response.body.country).toBe("Germany");
      });

      it("should return 404 for non-existent TUV center", async () => {
        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/tuvs/tuv?id=non-existent-id"
        );

        expect(response.status).toBe(404);
      });

      it("should return 400 when no ID is provided", async () => {
        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/tuvs/tuv"
        );

        expect(response.status).toBe(400);
      });
    });

    describe("PATCH /api/v1/fahrschule/tuvs/tuv - Update TUV Center", () => {
      it("should update TUV center basic details", async () => {
        const tuv = await createTuvInDb();
        const updateData = {
          id: tuv.id,
          city: "Hamburg",
          postcode: "20095",
        };

        const response = await authRequest(adminAccount.accessToken)
          .patch("/api/v1/fahrschule/tuvs/tuv")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.city).toBe("Hamburg");
        expect(response.body.postcode).toBe("20095");

        // Verify in database
        const dbTuv = await testPrisma.tuv.findUnique({
          where: { id: tuv.id },
        });
        expect(dbTuv?.city).toBe("Hamburg");
        expect(dbTuv?.postcode).toBe("20095");
      });

      it("should update TUV center description", async () => {
        const tuv = await createTuvInDb({ description: "Old description" });
        const updateData = {
          id: tuv.id,
          description: "Updated description with more details",
        };

        const response = await authRequest(adminAccount.accessToken)
          .patch("/api/v1/fahrschule/tuvs/tuv")
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.description).toBe("Updated description with more details");
      });

      it("should update TUV center active status", async () => {
        const tuv = await createTuvInDb({ is_active: true });

        const response = await authRequest(adminAccount.accessToken)
          .patch("/api/v1/fahrschule/tuvs/tuv")
          .send({
            id: tuv.id,
            is_active: false,
          });

        expect(response.status).toBe(200);
        expect(response.body.is_active).toBe(false);

        // Verify in database
        const dbTuv = await testPrisma.tuv.findUnique({
          where: { id: tuv.id },
        });
        expect(dbTuv?.is_active).toBe(false);
      });

      it("should update TUV center address", async () => {
        const tuv = await createTuvInDb({ address: "Old Street 1" });

        const response = await authRequest(adminAccount.accessToken)
          .patch("/api/v1/fahrschule/tuvs/tuv")
          .send({
            id: tuv.id,
            address: "New Boulevard 456",
          });

        expect(response.status).toBe(200);
        expect(response.body.address).toBe("New Boulevard 456");
      });

      it("should return 404 when updating non-existent TUV center", async () => {
        const response = await authRequest(adminAccount.accessToken)
          .patch("/api/v1/fahrschule/tuvs/tuv")
          .send({
            id: "non-existent-id",
            city: "Frankfurt",
          });

        expect(response.status).toBe(404);
      });

      it("should return 400 when no ID is provided for update", async () => {
        const response = await authRequest(adminAccount.accessToken)
          .patch("/api/v1/fahrschule/tuvs/tuv")
          .send({
            city: "Frankfurt",
          });

        expect(response.status).toBe(400);
      });
    });

    describe("DELETE /api/v1/fahrschule/tuvs - Soft Delete TUV Center", () => {
      it("should soft delete a TUV center", async () => {
        const tuv = await createTuvInDb();

        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/tuvs")
          .send({ id: [tuv.id] });

        expect(response.status).toBe(200);
        expect(response.body.deleted).toBeDefined();
        expect(response.body.records).toContain(tuv.id);

        // Verify soft delete in database
        const dbTuv = await testPrisma.tuv.findUnique({
          where: { id: tuv.id },
        });
        expect(dbTuv?.deleted_at).not.toBeNull();
      });

      it("should soft delete multiple TUV centers", async () => {
        const tuv1 = await createTuvInDb({ name: "TUV to Delete 1" });
        const tuv2 = await createTuvInDb({ name: "TUV to Delete 2" });

        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/tuvs")
          .send({ id: [tuv1.id, tuv2.id] });

        expect(response.status).toBe(200);
        expect(response.body.deleted.count).toBe(2);

        // Verify in database
        const dbTuv1 = await testPrisma.tuv.findUnique({
          where: { id: tuv1.id },
        });
        const dbTuv2 = await testPrisma.tuv.findUnique({
          where: { id: tuv2.id },
        });
        expect(dbTuv1?.deleted_at).not.toBeNull();
        expect(dbTuv2?.deleted_at).not.toBeNull();
      });

      it("should return error when deleting non-existent TUV centers", async () => {
        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/tuvs")
          .send({ id: ["non-existent-1", "non-existent-2"] });

        expect(response.status).toBe(404);
      });

      it("should return error when no IDs provided", async () => {
        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/tuvs")
          .send({ id: [] });

        expect(response.status).toBe(400);
      });

      it("should return error when id array is not provided", async () => {
        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/tuvs")
          .send({});

        expect(response.status).toBe(400);
      });
    });
  });

  // ============================================
  // SECTION 2: Field Validation
  // ============================================

  describe("Field Validation", () => {
    describe("Required Field Validation", () => {
      it("should reject TUV center without name", async () => {
        const tuvData = generateTuvData();
        delete (tuvData as any).name;

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        // Prisma will reject null values for required fields
        expect([400, 500]).toContain(response.status);
      });

      it("should reject TUV center without city", async () => {
        const tuvData = generateTuvData();
        delete (tuvData as any).city;

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect([400, 500]).toContain(response.status);
      });

      it("should reject TUV center without postcode", async () => {
        const tuvData = generateTuvData();
        delete (tuvData as any).postcode;

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect([400, 500]).toContain(response.status);
      });

      it("should reject TUV center without address", async () => {
        const tuvData = generateTuvData();
        delete (tuvData as any).address;

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect([400, 500]).toContain(response.status);
      });

      it("should reject TUV center without country", async () => {
        const tuvData = generateTuvData();
        delete (tuvData as any).country;

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect([400, 500]).toContain(response.status);
      });
    });

    describe("Unique Name Constraint", () => {
      it("should reject creating TUV center with duplicate name", async () => {
        const existingTuv = await createTuvInDb({ name: "Unique TUV Name" });

        const duplicateTuvData = {
          ...generateTuvData(),
          name: existingTuv.name, // Use same name
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(duplicateTuvData);

        // Prisma throws unique constraint violation
        expect([400, 500]).toContain(response.status);
      });

      it("should allow different TUV centers with unique names", async () => {
        const tuv1Data = generateTuvData({ name: `TUV Unique 1 ${Date.now()}` });
        const tuv2Data = generateTuvData({ name: `TUV Unique 2 ${Date.now()}` });

        const response1 = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuv1Data);
        const response2 = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuv2Data);

        expect(response1.status).toBe(201);
        expect(response2.status).toBe(201);
      });
    });

    describe("Field Length Validation", () => {
      it("should reject TUV center with name exceeding 50 characters", async () => {
        const tuvData = {
          ...generateTuvData(),
          name: "A".repeat(51), // Exceeds 50 char limit
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect([400, 500]).toContain(response.status);
      });

      it("should accept TUV center with name exactly 50 characters", async () => {
        const tuvData = {
          ...generateTuvData(),
          name: "A".repeat(50), // Exactly 50 chars
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect(response.status).toBe(201);
      });

      it("should reject TUV center with city exceeding 30 characters", async () => {
        const tuvData = {
          ...generateTuvData(),
          city: "A".repeat(31), // Exceeds 30 char limit
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect([400, 500]).toContain(response.status);
      });

      it("should reject TUV center with postcode exceeding 10 characters", async () => {
        const tuvData = {
          ...generateTuvData(),
          postcode: "12345678901", // Exceeds 10 char limit
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect([400, 500]).toContain(response.status);
      });

      it("should reject TUV center with description exceeding 100 characters", async () => {
        const tuvData = {
          ...generateTuvData(),
          description: "A".repeat(101), // Exceeds 100 char limit
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect([400, 500]).toContain(response.status);
      });

      it("should reject TUV center with address exceeding 80 characters", async () => {
        const tuvData = {
          ...generateTuvData(),
          address: "A".repeat(81), // Exceeds 80 char limit
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect([400, 500]).toContain(response.status);
      });

      it("should reject TUV center with country exceeding 50 characters", async () => {
        const tuvData = {
          ...generateTuvData(),
          country: "A".repeat(51), // Exceeds 50 char limit
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect([400, 500]).toContain(response.status);
      });
    });
  });

  // ============================================
  // SECTION 3: Authentication and Authorization
  // ============================================

  describe("Authentication and Authorization", () => {
    describe("Authentication Requirements", () => {
      it("should reject request without authentication", async () => {
        const response = await request(app).get("/api/v1/fahrschule/tuvs");

        expect(response.status).toBe(401);
      });

      it("should reject request with invalid token", async () => {
        const response = await request(app)
          .get("/api/v1/fahrschule/tuvs")
          .set("Authorization", "Bearer invalid-token");

        expect(response.status).toBe(401);
      });

      it("should reject POST request without authentication", async () => {
        const tuvData = generateTuvData();

        const response = await request(app)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect(response.status).toBe(401);
      });

      it("should reject DELETE request without authentication", async () => {
        const tuv = await createTuvInDb();

        const response = await request(app)
          .delete("/api/v1/fahrschule/tuvs")
          .send({ id: [tuv.id] });

        expect(response.status).toBe(401);
      });

      it("should reject PATCH request without authentication", async () => {
        const tuv = await createTuvInDb();

        const response = await request(app)
          .patch("/api/v1/fahrschule/tuvs/tuv")
          .send({ id: tuv.id, city: "Updated" });

        expect(response.status).toBe(401);
      });
    });

    describe("Permission Checks", () => {
      it("should allow user with READ_VEHICLES permission to list TUV centers", async () => {
        await createTuvInDb();

        const response = await authRequest(readOnlyAccount.accessToken).get(
          "/api/v1/fahrschule/tuvs"
        );

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
      });

      it("should allow user with READ_VEHICLES permission to get single TUV center", async () => {
        const tuv = await createTuvInDb();

        const response = await authRequest(readOnlyAccount.accessToken).get(
          `/api/v1/fahrschule/tuvs/tuv?id=${tuv.id}`
        );

        expect(response.status).toBe(200);
        expect(response.body.id).toBe(tuv.id);
      });

      it("should reject user without UPDATE_VEHICLES permission from creating TUV center", async () => {
        const tuvData = generateTuvData();

        const response = await authRequest(readOnlyAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect(response.status).toBe(403);
      });

      it("should reject user without UPDATE_VEHICLES permission from updating TUV center", async () => {
        const tuv = await createTuvInDb();

        const response = await authRequest(readOnlyAccount.accessToken)
          .patch("/api/v1/fahrschule/tuvs/tuv")
          .send({ id: tuv.id, city: "Updated" });

        expect(response.status).toBe(403);
      });

      it("should reject user without UPDATE_VEHICLES permission from deleting TUV center", async () => {
        const tuv = await createTuvInDb();

        const response = await authRequest(readOnlyAccount.accessToken)
          .delete("/api/v1/fahrschule/tuvs")
          .send({ id: [tuv.id] });

        expect(response.status).toBe(403);
      });

      it("should allow admin to perform all TUV operations", async () => {
        // Create
        const tuvData = generateTuvData();
        const createResponse = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);
        expect(createResponse.status).toBe(201);

        const tuvId = createResponse.body.id;

        // Read
        const getResponse = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/tuvs/tuv?id=${tuvId}`
        );
        expect(getResponse.status).toBe(200);

        // Update
        const updateResponse = await authRequest(adminAccount.accessToken)
          .patch("/api/v1/fahrschule/tuvs/tuv")
          .send({ id: tuvId, city: "Updated City" });
        expect(updateResponse.status).toBe(200);

        // Delete
        const deleteResponse = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/tuvs")
          .send({ id: [tuvId] });
        expect(deleteResponse.status).toBe(200);
      });
    });
  });

  // ============================================
  // SECTION 4: Edge Cases and Special Scenarios
  // ============================================

  describe("Edge Cases and Special Scenarios", () => {
    it("should handle creating TUV center with minimal required fields", async () => {
      const minimalTuvData = {
        name: `Minimal TUV ${Date.now()}`,
        city: "Berlin",
        postcode: "10115",
        address: "Test Street 1",
        country: "Germany",
      };

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/tuvs")
        .send(minimalTuvData);

      expect(response.status).toBe(201);
      expect(response.body.name).toBe(minimalTuvData.name);
      expect(response.body.is_active).toBe(true); // Default value
    });

    it("should handle concurrent TUV center updates", async () => {
      const tuv = await createTuvInDb();

      // Make concurrent update requests
      const updatePromises = [
        authRequest(adminAccount.accessToken)
          .patch("/api/v1/fahrschule/tuvs/tuv")
          .send({ id: tuv.id, city: "Berlin" }),
        authRequest(adminAccount.accessToken)
          .patch("/api/v1/fahrschule/tuvs/tuv")
          .send({ id: tuv.id, city: "Munich" }),
        authRequest(adminAccount.accessToken)
          .patch("/api/v1/fahrschule/tuvs/tuv")
          .send({ id: tuv.id, city: "Hamburg" }),
      ];

      const responses = await Promise.all(updatePromises);

      // All should succeed (last one wins in DB)
      responses.forEach(response => {
        expect(response.status).toBe(200);
      });

      // Final state should be one of the cities
      const dbTuv = await testPrisma.tuv.findUnique({
        where: { id: tuv.id },
      });
      expect(["Berlin", "Munich", "Hamburg"]).toContain(dbTuv?.city);
    });

    it("should handle German characters in TUV center data", async () => {
      const germanTuvData = {
        ...generateTuvData(),
        name: `TUV Prufstelle Munchen ${Date.now()}`,
        city: "Munchen",
        address: "Goethestrasse 42",
        description: "Technischer Uberwachungsverein",
      };

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/tuvs")
        .send(germanTuvData);

      expect(response.status).toBe(201);
      expect(response.body.city).toBe("Munchen");
      expect(response.body.address).toBe("Goethestrasse 42");
    });

    it("should handle special characters in address", async () => {
      const tuvData = {
        ...generateTuvData(),
        address: "Strasse 1/2, Gebaude A, 3. OG",
      };

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/tuvs")
        .send(tuvData);

      expect(response.status).toBe(201);
      expect(response.body.address).toBe("Strasse 1/2, Gebaude A, 3. OG");
    });

    it("should handle reactivating a deactivated TUV center", async () => {
      const tuv = await createTuvInDb({ is_active: false });

      // Verify it's inactive
      expect(tuv.is_active).toBe(false);

      // Reactivate
      const response = await authRequest(adminAccount.accessToken)
        .patch("/api/v1/fahrschule/tuvs/tuv")
        .send({ id: tuv.id, is_active: true });

      expect(response.status).toBe(200);
      expect(response.body.is_active).toBe(true);

      // Verify in database
      const dbTuv = await testPrisma.tuv.findUnique({
        where: { id: tuv.id },
      });
      expect(dbTuv?.is_active).toBe(true);
    });

    it("should handle updating multiple fields at once", async () => {
      const tuv = await createTuvInDb({
        city: "Berlin",
        postcode: "10115",
        description: "Old description",
      });

      const updateData = {
        id: tuv.id,
        city: "Frankfurt",
        postcode: "60311",
        description: "New comprehensive description",
        address: "New Address 789",
      };

      const response = await authRequest(adminAccount.accessToken)
        .patch("/api/v1/fahrschule/tuvs/tuv")
        .send(updateData);

      expect(response.status).toBe(200);
      expect(response.body.city).toBe("Frankfurt");
      expect(response.body.postcode).toBe("60311");
      expect(response.body.description).toBe("New comprehensive description");
      expect(response.body.address).toBe("New Address 789");
    });

    it("should preserve unchanged fields when updating specific fields", async () => {
      const tuv = await createTuvInDb({
        city: "Berlin",
        postcode: "10115",
        description: "Original description",
        address: "Original Address 123",
      });

      // Update only city
      const response = await authRequest(adminAccount.accessToken)
        .patch("/api/v1/fahrschule/tuvs/tuv")
        .send({ id: tuv.id, city: "Hamburg" });

      expect(response.status).toBe(200);
      expect(response.body.city).toBe("Hamburg");
      // Other fields should remain unchanged
      expect(response.body.postcode).toBe("10115");
      expect(response.body.description).toBe("Original description");
      expect(response.body.address).toBe("Original Address 123");
    });

    it("should handle empty string update for optional description", async () => {
      const tuv = await createTuvInDb({ description: "Some description" });

      const response = await authRequest(adminAccount.accessToken)
        .patch("/api/v1/fahrschule/tuvs/tuv")
        .send({ id: tuv.id, description: "" });

      expect(response.status).toBe(200);
      // Empty string is valid for optional field
      expect(response.body.description).toBe("");
    });

    it("should handle very long description at limit", async () => {
      const tuvData = {
        ...generateTuvData(),
        description: "A".repeat(100), // Exactly at limit
      };

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/tuvs")
        .send(tuvData);

      expect(response.status).toBe(201);
      expect(response.body.description.length).toBe(100);
    });
  });

  // ============================================
  // SECTION 5: Partial Deletion Scenarios
  // ============================================

  describe("Partial Deletion Scenarios", () => {
    it("should handle deleting one valid and one invalid ID", async () => {
      const tuv = await createTuvInDb();

      const response = await authRequest(adminAccount.accessToken)
        .delete("/api/v1/fahrschule/tuvs")
        .send({ id: [tuv.id, "non-existent-id"] });

      // Should fail because one ID is invalid
      expect(response.status).toBe(404);
    });

    it("should handle deleting already deleted TUV center", async () => {
      const tuv = await createTuvInDb({ deleted_at: new Date() });

      const response = await authRequest(adminAccount.accessToken)
        .delete("/api/v1/fahrschule/tuvs")
        .send({ id: [tuv.id] });

      // Behavior depends on implementation - either 200 with 0 affected or 404
      expect([200, 404]).toContain(response.status);
    });
  });

  // ============================================
  // SECTION 6: Response Format Verification
  // ============================================

  describe("Response Format Verification", () => {
    it("should return proper structure on successful create", async () => {
      const tuvData = generateTuvData();

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/tuvs")
        .send(tuvData);

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty("id");
      expect(response.body).toHaveProperty("name");
      expect(response.body).toHaveProperty("city");
      expect(response.body).toHaveProperty("postcode");
      expect(response.body).toHaveProperty("address");
      expect(response.body).toHaveProperty("country");
      expect(response.body).toHaveProperty("is_active");
      expect(response.body).toHaveProperty("created_at");
    });

    it("should return array on list request", async () => {
      await createTuvInDb();

      const response = await authRequest(adminAccount.accessToken).get(
        "/api/v1/fahrschule/tuvs"
      );

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
      if (response.body.length > 0) {
        expect(response.body[0]).toHaveProperty("id");
        expect(response.body[0]).toHaveProperty("name");
      }
    });

    it("should return deleted count and records on delete", async () => {
      const tuv = await createTuvInDb();

      const response = await authRequest(adminAccount.accessToken)
        .delete("/api/v1/fahrschule/tuvs")
        .send({ id: [tuv.id] });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty("deleted");
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("records");
      expect(response.body.records).toContain(tuv.id);
    });

    it("should return proper error structure on validation failure", async () => {
      const response = await authRequest(adminAccount.accessToken)
        .delete("/api/v1/fahrschule/tuvs")
        .send({ id: [] });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty("message");
    });

    it("should return proper error structure on not found", async () => {
      const response = await authRequest(adminAccount.accessToken).get(
        "/api/v1/fahrschule/tuvs/tuv?id=non-existent-id"
      );

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty("message");
    });
  });

  // ============================================
  // SECTION 7: Database Integrity
  // ============================================

  describe("Database Integrity", () => {
    it("should maintain data integrity after multiple create operations", async () => {
      const createdIds: string[] = [];

      for (let i = 0; i < 5; i++) {
        const tuvData = generateTuvData({ name: `Integrity Test TUV ${i} ${Date.now()}` });
        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/tuvs")
          .send(tuvData);

        expect(response.status).toBe(201);
        createdIds.push(response.body.id);
      }

      // Verify all records exist in database
      const dbRecords = await testPrisma.tuv.findMany({
        where: { id: { in: createdIds } },
      });

      expect(dbRecords.length).toBe(5);
    });

    it("should maintain unique constraint after update attempt", async () => {
      const tuv1 = await createTuvInDb({ name: "First TUV Center" });
      const tuv2 = await createTuvInDb({ name: "Second TUV Center" });

      // Try to update tuv2's name to match tuv1's name
      const response = await authRequest(adminAccount.accessToken)
        .patch("/api/v1/fahrschule/tuvs/tuv")
        .send({ id: tuv2.id, name: tuv1.name });

      // Should fail due to unique constraint
      expect([400, 500]).toContain(response.status);

      // Verify tuv2's name wasn't changed in database
      const dbTuv2 = await testPrisma.tuv.findUnique({
        where: { id: tuv2.id },
      });
      expect(dbTuv2?.name).toBe("Second TUV Center");
    });

    it("should handle rapid consecutive requests", async () => {
      const requests = [];
      for (let i = 0; i < 10; i++) {
        const tuvData = generateTuvData({ name: `Rapid Test ${i} ${Date.now()}` });
        requests.push(
          authRequest(adminAccount.accessToken)
            .post("/api/v1/fahrschule/tuvs")
            .send(tuvData)
        );
      }

      const responses = await Promise.all(requests);

      // All requests should succeed
      responses.forEach(response => {
        expect(response.status).toBe(201);
      });

      // Verify all records created
      const count = await testPrisma.tuv.count({
        where: { deleted_at: null },
      });
      expect(count).toBeGreaterThanOrEqual(10);
    });
  });
});
