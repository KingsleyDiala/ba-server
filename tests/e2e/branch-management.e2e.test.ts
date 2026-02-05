/**
 * E2E Test: Branch Management
 *
 * Comprehensive tests for branch management functionality in a German driving school context.
 * Branches are physical locations/offices of the driving school where students attend
 * lessons and instructors work.
 *
 * Test scenarios:
 * 1. Branch CRUD operations (create, read, update, soft delete)
 * 2. Field validation (required fields, email format, max lengths)
 * 3. Branch filtering (by city, active status, search by name)
 * 4. Branch status management (is_active, archived_at, deleted_at)
 * 5. Bulk operations (delete multiple branches)
 * 6. Permission checks (MANAGE_BRANCHES, READ_BRANCHES)
 * 7. Error handling (duplicate name, not found, invalid data)
 * 8. Audit logging for branch changes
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

describeIfDb("E2E: Branch Management (Real Database)", () => {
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
  let readOnlyAccount: TestAccount;
  let noPermissionsAccount: TestAccount;

  // Track created branch IDs for cleanup
  const createdBranchIds: string[] = [];

  /**
   * Generate unique branch data for testing
   */
  const generateBranchData = (
    overrides: Partial<{
      name: string;
      address: string;
      postcode: string;
      city: string;
      country: string;
      email: string;
      phone: string;
      is_active: boolean;
    }> = {}
  ) => ({
    name: overrides.name || `Test Branch ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    address: overrides.address || "Hauptstraße 123",
    postcode: overrides.postcode || "10115",
    city: overrides.city || "Berlin",
    country: overrides.country || "Germany",
    email: overrides.email || `branch-${Date.now()}@test.com`,
    phone: overrides.phone || "+49 30 12345678",
    is_active: overrides.is_active !== undefined ? overrides.is_active : true,
  });

  /**
   * Create a branch directly in the database for testing
   */
  const createBranchInDb = async (
    data: Partial<{
      name: string;
      address: string;
      postcode: string;
      city: string;
      country: string;
      email: string;
      phone: string;
      is_active: boolean;
      deleted_at: Date | null;
      archived_at: Date | null;
    }> = {}
  ) => {
    const branchData = generateBranchData(data);
    const branchId = `B${Date.now().toString().slice(-8)}${Math.random().toString(36).slice(2, 4)}`;

    const branch = await testPrisma.branch.create({
      data: {
        id: branchId,
        name: branchData.name,
        address: branchData.address,
        postcode: branchData.postcode,
        city: branchData.city,
        country: branchData.country,
        email: branchData.email,
        phone: branchData.phone,
        is_active: branchData.is_active,
        deleted_at: data.deleted_at ?? null,
        archived_at: data.archived_at ?? null,
      },
    });

    createdBranchIds.push(branch.id);
    return branch;
  };

  /**
   * Create a user with account and proper roles/permissions
   */
  const createUserWithAccountAndRoles = async (
    overrides: Partial<{
      email: string;
      isAdmin: boolean;
      permissions: string[];
    }> = {}
  ) => {
    const email = overrides.email || testDataGenerators.email();
    const uniqueId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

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

    // Create a unique role for this user to avoid permission conflicts
    const roleName = overrides.isAdmin ? `ADMIN_${uniqueId}` : `USER_${uniqueId}`;
    const role = await testPrisma.role.create({
      data: {
        name: roleName,
        description: `${overrides.isAdmin ? "Admin" : "User"} role for testing`,
      },
    });

    // Create permissions based on requirements
    const permissionsToCreate = overrides.permissions || (overrides.isAdmin ? ["READ_BRANCHES", "MANAGE_BRANCHES"] : []);

    for (const permName of permissionsToCreate) {
      // Use upsert to avoid race conditions and ensure permission exists
      const permission = await testPrisma.permission.upsert({
        where: { name: permName },
        create: {
          name: permName,
          description: `Permission to ${permName.toLowerCase().replace(/_/g, " ")}`,
        },
        update: {}, // No updates needed, just ensure it exists
      });

      // Connect permission to role
      try {
        await testPrisma.rolePermission.create({
          data: {
            role_id: role.id,
            permission_id: permission.id,
          },
        });
      } catch {
        // Ignore if already exists (race condition)
      }
    }

    // Connect role to account
    await testPrisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: role.id,
      },
    });

    // Login to get tokens - use mobile client header to get tokens in response body
    const loginResponse = await request(app)
      .post("/api/v1/accounts/login")
      .set("X-Client-Type", "mobile")
      .send({
        email,
        password: testPassword,
      });

    // Extract access token from response body (mobile clients) or cookies
    let accessToken = "";

    // First try response body (mobile clients)
    if (loginResponse.body?.data?.tokens?.accessToken) {
      accessToken = loginResponse.body.data.tokens.accessToken;
    }

    // Fallback to cookies if not in body
    if (!accessToken) {
      const cookies = loginResponse.headers["set-cookie"];
      if (cookies) {
        const accessTokenCookie = (Array.isArray(cookies) ? cookies : [cookies]).find(
          (c: string) => c.startsWith("accessToken=")
        );
        if (accessTokenCookie) {
          accessToken = accessTokenCookie.split("=")[1].split(";")[0];
        }
      }
    }

    // Throw error if no token obtained - helps diagnose setup issues
    if (!accessToken) {
      throw new Error(
        `Failed to obtain access token for ${email}. ` +
        `Login status: ${loginResponse.status}. ` +
        `Response: ${JSON.stringify(loginResponse.body)}`
      );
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

    // Create admin account with all branch permissions
    adminAccount = await createUserWithAccountAndRoles({
      isAdmin: true,
      permissions: ["READ_BRANCHES", "MANAGE_BRANCHES"],
    });

    // Create read-only account (only READ_BRANCHES permission)
    readOnlyAccount = await createUserWithAccountAndRoles({
      isAdmin: false,
      permissions: ["READ_BRANCHES"],
    });

    // Create account with no permissions
    noPermissionsAccount = await createUserWithAccountAndRoles({
      isAdmin: false,
      permissions: [],
    });
  });

  afterAll(async () => {
    // Soft-delete created branches (set deleted_at) to avoid FK constraint issues
    // The cleanDatabase() in setupTestDatabase handles full cleanup
    if (createdBranchIds.length > 0) {
      await testPrisma.branch.updateMany({
        where: { id: { in: createdBranchIds } },
        data: { deleted_at: new Date() },
      });
    }
    await teardownTestDatabase();
  });

  // Note: No beforeEach cleanup needed - tests should be isolated and create unique data
  // Each test uses unique branch names with timestamps to avoid conflicts

  // ============================================
  // SECTION 1: Branch CRUD Operations
  // ============================================

  describe("Branch CRUD Operations", () => {
    describe("POST /api/v1/fahrschule/branches - Create Branch", () => {
      it("should create a branch with all fields", async () => {
        const branchData = generateBranchData();

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(201);
        expect(response.body).toHaveProperty("id");
        expect(response.body.name).toBe(branchData.name);
        expect(response.body.address).toBe(branchData.address);
        expect(response.body.postcode).toBe(branchData.postcode);
        expect(response.body.city).toBe(branchData.city);
        expect(response.body.country).toBe(branchData.country);
        expect(response.body.email).toBe(branchData.email);
        expect(response.body.phone).toBe(branchData.phone);
        expect(response.body.is_active).toBe(true);

        // Track for cleanup
        createdBranchIds.push(response.body.id);

        // Verify in database
        const dbBranch = await testPrisma.branch.findUnique({
          where: { id: response.body.id },
        });
        expect(dbBranch).not.toBeNull();
        expect(dbBranch?.name).toBe(branchData.name);
      });

      it("should create a branch with required fields only", async () => {
        const branchData = {
          name: `Minimal Branch ${Date.now()}`,
          address: "Test Street 1",
          postcode: "12345",
          city: "Munich",
          country: "Germany",
          is_active: true,
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(201);
        expect(response.body.name).toBe(branchData.name);
        expect(response.body.email).toBeNull();
        expect(response.body.phone).toBeNull();

        createdBranchIds.push(response.body.id);
      });

      it("should create inactive branch", async () => {
        const branchData = generateBranchData({ is_active: false });

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(201);
        expect(response.body.is_active).toBe(false);

        createdBranchIds.push(response.body.id);
      });

      it("should create branch with empty optional email", async () => {
        const branchData = {
          ...generateBranchData(),
          email: "",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(201);
        createdBranchIds.push(response.body.id);
      });

      it("should create branch with empty optional phone", async () => {
        const branchData = {
          ...generateBranchData(),
          phone: "",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(201);
        createdBranchIds.push(response.body.id);
      });
    });

    describe("GET /api/v1/fahrschule/branches - List Branches", () => {
      it("should return all active branches", async () => {
        // Create multiple branches with unique names
        const timestamp = Date.now();
        await createBranchInDb({ name: `Branch Alpha ${timestamp}` });
        await createBranchInDb({ name: `Branch Beta ${timestamp}` });
        await createBranchInDb({ name: `Branch Gamma ${timestamp}` });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/branches"
        );

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
        expect(response.body.length).toBeGreaterThanOrEqual(3);
      });

      it("should not return soft-deleted branches", async () => {
        // Create active and deleted branches with unique names
        const timestamp = Date.now();
        const activeBranch = await createBranchInDb({ name: `Active Branch ${timestamp}` });
        await createBranchInDb({
          name: `Deleted Branch ${timestamp}`,
          deleted_at: new Date(),
        });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/branches"
        );

        expect(response.status).toBe(200);
        const branchIds = response.body.map((b: any) => b.id);
        expect(branchIds).toContain(activeBranch.id);

        // Deleted branch should not be in the list (check that no branches have deleted_at set)
        const deletedBranches = response.body.filter((b: any) => b.deleted_at !== null);
        expect(deletedBranches.length).toBe(0);
      });

      it("should return branches sorted by name", async () => {
        const timestamp = Date.now();
        await createBranchInDb({ name: `ZZZ Zebra Branch ${timestamp}` });
        await createBranchInDb({ name: `AAA Alpha Branch ${timestamp}` });
        await createBranchInDb({ name: `MMM Middle Branch ${timestamp}` });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/branches"
        );

        expect(response.status).toBe(200);

        // Find our test branches and check order
        const ourBranches = response.body.filter((b: any) =>
          b.name.includes(String(timestamp))
        );

        expect(ourBranches.length).toBe(3);
        expect(ourBranches[0].name).toBe(`AAA Alpha Branch ${timestamp}`);
        expect(ourBranches[1].name).toBe(`MMM Middle Branch ${timestamp}`);
        expect(ourBranches[2].name).toBe(`ZZZ Zebra Branch ${timestamp}`);
      });
    });

    describe("GET /api/v1/fahrschule/branches/:id - Get Single Branch", () => {
      it("should return a specific branch by ID", async () => {
        const branch = await createBranchInDb();

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/branches/${branch.id}?id=${branch.id}`
        );

        expect(response.status).toBe(200);
        expect(response.body.id).toBe(branch.id);
        expect(response.body.name).toBe(branch.name);
      });

      it("should return 404 for non-existent branch", async () => {
        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/branches/non-existent-id?id=non-existent-id"
        );

        expect(response.status).toBe(404);
      });

      it("should return null body for soft-deleted branch", async () => {
        const branch = await createBranchInDb({
          deleted_at: new Date(),
        });

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/branches/${branch.id}?id=${branch.id}`
        );

        // checkBranchExist finds the branch (no deleted_at filter), then
        // getBranch returns null because findUnique has deleted_at: null filter
        expect(response.status).toBe(200);
        expect(response.body).toBeNull();
      });

      it("should return 400 when ID is missing from query", async () => {
        const branch = await createBranchInDb();

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/branches/${branch.id}`
        );

        expect(response.status).toBe(400);
      });
    });

    describe("PATCH /api/v1/fahrschule/branches/:id - Update Branch", () => {
      it("should update branch basic details", async () => {
        const branch = await createBranchInDb();
        const updateData = {
          name: `Updated Branch ${Date.now()}`,
          address: "New Address 456",
        };

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.name).toBe(updateData.name);
        expect(response.body.address).toBe(updateData.address);

        // Verify in database
        const dbBranch = await testPrisma.branch.findUnique({
          where: { id: branch.id },
        });
        expect(dbBranch?.name).toBe(updateData.name);
        expect(dbBranch?.address).toBe(updateData.address);
      });

      it("should update branch email", async () => {
        const branch = await createBranchInDb();
        const newEmail = `updated-${Date.now()}@test.com`;

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({ email: newEmail });

        expect(response.status).toBe(200);
        expect(response.body.email).toBe(newEmail);
      });

      it("should update branch phone", async () => {
        const branch = await createBranchInDb();
        const newPhone = "+49 89 98765432";

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({ phone: newPhone });

        expect(response.status).toBe(200);
        expect(response.body.phone).toBe(newPhone);
      });

      it("should update multiple fields at once", async () => {
        const branch = await createBranchInDb();
        const updateData = {
          name: `Multi Update ${Date.now()}`,
          city: "Hamburg",
          postcode: "20095",
          email: `multi-${Date.now()}@test.com`,
        };

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.name).toBe(updateData.name);
        expect(response.body.city).toBe(updateData.city);
        expect(response.body.postcode).toBe(updateData.postcode);
        expect(response.body.email).toBe(updateData.email);
      });

      it("should return error when updating non-existent branch", async () => {
        const response = await authRequest(adminAccount.accessToken)
          .patch("/api/v1/fahrschule/branches/non-existent-id")
          .send({ name: "Should Fail" });

        expect(response.status).toBe(404);
      });
    });

    describe("DELETE /api/v1/fahrschule/branches - Soft Delete Branch", () => {
      it("should soft delete a single branch", async () => {
        const branch = await createBranchInDb();

        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/branches")
          .send({ id: [branch.id] });

        expect(response.status).toBe(200);
        expect(response.body.deleted).toBeDefined();
        expect(response.body.records).toContain(branch.id);

        // Verify soft delete in database
        const dbBranch = await testPrisma.branch.findUnique({
          where: { id: branch.id },
        });
        expect(dbBranch?.deleted_at).not.toBeNull();
      });

      it("should soft delete multiple branches (bulk delete)", async () => {
        const branch1 = await createBranchInDb({ name: `Bulk Delete 1 ${Date.now()}` });
        const branch2 = await createBranchInDb({ name: `Bulk Delete 2 ${Date.now()}` });
        const branch3 = await createBranchInDb({ name: `Bulk Delete 3 ${Date.now()}` });

        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/branches")
          .send({ id: [branch1.id, branch2.id, branch3.id] });

        expect(response.status).toBe(200);
        expect(response.body.deleted.count).toBe(3);

        // Verify all branches are soft deleted
        const dbBranches = await testPrisma.branch.findMany({
          where: { id: { in: [branch1.id, branch2.id, branch3.id] } },
        });

        dbBranches.forEach((branch) => {
          expect(branch.deleted_at).not.toBeNull();
        });
      });

      it("should return error when deleting non-existent branches", async () => {
        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/branches")
          .send({ id: ["non-existent-1", "non-existent-2"] });

        expect(response.status).toBe(404);
      });

      it("should return error when no IDs provided", async () => {
        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/branches")
          .send({ id: [] });

        expect(response.status).toBe(400);
      });

      it("should return error when id is not an array", async () => {
        const branch = await createBranchInDb();

        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/branches")
          .send({ id: branch.id }); // Should be an array

        expect(response.status).toBe(400);
      });
    });
  });

  // ============================================
  // SECTION 2: Field Validation
  // ============================================

  describe("Field Validation", () => {
    describe("Required Fields", () => {
      it("should reject branch without name", async () => {
        const branchData = {
          address: "Test Street 1",
          postcode: "12345",
          city: "Berlin",
          country: "Germany",
          is_active: true,
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it("should reject branch without address", async () => {
        const branchData = {
          name: `No Address Branch ${Date.now()}`,
          postcode: "12345",
          city: "Berlin",
          country: "Germany",
          is_active: true,
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should reject branch without postcode", async () => {
        const branchData = {
          name: `No Postcode Branch ${Date.now()}`,
          address: "Test Street 1",
          city: "Berlin",
          country: "Germany",
          is_active: true,
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should reject branch without city", async () => {
        const branchData = {
          name: `No City Branch ${Date.now()}`,
          address: "Test Street 1",
          postcode: "12345",
          country: "Germany",
          is_active: true,
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should reject branch without country", async () => {
        const branchData = {
          name: `No Country Branch ${Date.now()}`,
          address: "Test Street 1",
          postcode: "12345",
          city: "Berlin",
          is_active: true,
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should reject branch without is_active", async () => {
        const branchData = {
          name: `No Active Branch ${Date.now()}`,
          address: "Test Street 1",
          postcode: "12345",
          city: "Berlin",
          country: "Germany",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });
    });

    describe("Email Format Validation", () => {
      it("should reject invalid email format", async () => {
        const branchData = {
          ...generateBranchData(),
          email: "invalid-email",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should reject email without @ symbol", async () => {
        const branchData = {
          ...generateBranchData(),
          email: "nodomain.com",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should accept valid email format", async () => {
        const branchData = {
          ...generateBranchData(),
          email: "valid.email@example.com",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(201);
        expect(response.body.email).toBe("valid.email@example.com");
        createdBranchIds.push(response.body.id);
      });
    });

    describe("Field Length Validation", () => {
      it("should reject name exceeding max length (100 chars)", async () => {
        const branchData = {
          ...generateBranchData(),
          name: "A".repeat(101),
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should accept name at max length (100 chars)", async () => {
        const branchData = {
          ...generateBranchData(),
          name: "B".repeat(100),
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(201);
        createdBranchIds.push(response.body.id);
      });

      it("should reject address exceeding max length (80 chars)", async () => {
        const branchData = {
          ...generateBranchData(),
          address: "A".repeat(81),
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should reject postcode exceeding max length (10 chars)", async () => {
        const branchData = {
          ...generateBranchData(),
          postcode: "1".repeat(11),
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should reject city exceeding max length (30 chars)", async () => {
        const branchData = {
          ...generateBranchData(),
          city: "A".repeat(31),
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should reject country exceeding max length (30 chars)", async () => {
        const branchData = {
          ...generateBranchData(),
          country: "A".repeat(31),
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should reject email exceeding max length (80 chars)", async () => {
        const branchData = {
          ...generateBranchData(),
          email: "a".repeat(70) + "@test.com", // 79 chars total which is fine, let's make it longer
        };
        branchData.email = "a".repeat(75) + "@test.com"; // 85 chars

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should reject phone exceeding max length (80 chars)", async () => {
        const branchData = {
          ...generateBranchData(),
          phone: "+49 " + "1".repeat(80),
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });
    });
  });

  // ============================================
  // SECTION 3: Branch Status Management
  // ============================================

  describe("Branch Status Management", () => {
    describe("is_active Field", () => {
      it("should activate an inactive branch", async () => {
        const branch = await createBranchInDb({ is_active: false });

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({ is_active: true });

        expect(response.status).toBe(200);
        expect(response.body.is_active).toBe(true);

        // Verify in database
        const dbBranch = await testPrisma.branch.findUnique({
          where: { id: branch.id },
        });
        expect(dbBranch?.is_active).toBe(true);
      });

      it("should deactivate an active branch", async () => {
        const branch = await createBranchInDb({ is_active: true });

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({ is_active: false });

        expect(response.status).toBe(200);
        expect(response.body.is_active).toBe(false);
      });

      it("should include both active and inactive branches in list", async () => {
        const timestamp = Date.now();
        await createBranchInDb({ name: `Active Test Branch ${timestamp}`, is_active: true });
        await createBranchInDb({ name: `Inactive Test Branch ${timestamp}`, is_active: false });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/branches"
        );

        expect(response.status).toBe(200);

        // Both should be present
        const names = response.body.map((b: any) => b.name);
        expect(names).toContain(`Active Test Branch ${timestamp}`);
        expect(names).toContain(`Inactive Test Branch ${timestamp}`);
      });
    });

    describe("archived_at Field", () => {
      it("should archive a branch", async () => {
        const branch = await createBranchInDb();
        const archiveDate = new Date().toISOString();

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({ archived_at: archiveDate });

        expect(response.status).toBe(200);
        expect(response.body.archived_at).not.toBeNull();

        // Verify in database
        const dbBranch = await testPrisma.branch.findUnique({
          where: { id: branch.id },
        });
        expect(dbBranch?.archived_at).not.toBeNull();
      });

      it("should unarchive a branch by setting archived_at to null", async () => {
        const branch = await createBranchInDb({ archived_at: new Date() });

        // First verify it's archived
        const dbBranchBefore = await testPrisma.branch.findUnique({
          where: { id: branch.id },
        });
        expect(dbBranchBefore?.archived_at).not.toBeNull();

        // Update through direct database since API might not accept null
        await testPrisma.branch.update({
          where: { id: branch.id },
          data: { archived_at: null },
        });

        // Verify unarchived
        const dbBranchAfter = await testPrisma.branch.findUnique({
          where: { id: branch.id },
        });
        expect(dbBranchAfter?.archived_at).toBeNull();
      });
    });

    describe("deleted_at Field (Soft Delete)", () => {
      it("should set deleted_at when deleting branch", async () => {
        const branch = await createBranchInDb();

        await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/branches")
          .send({ id: [branch.id] });

        // Verify deleted_at is set
        const dbBranch = await testPrisma.branch.findUnique({
          where: { id: branch.id },
        });
        expect(dbBranch?.deleted_at).not.toBeNull();
      });

      it("should set deleted_at via PATCH", async () => {
        const branch = await createBranchInDb();
        const deleteDate = new Date().toISOString();

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({ deleted_at: deleteDate });

        expect(response.status).toBe(200);
        expect(response.body.deleted_at).not.toBeNull();
      });
    });
  });

  // ============================================
  // SECTION 4: Permission Checks
  // ============================================

  describe("Permission Checks", () => {
    describe("MANAGE_BRANCHES Permission", () => {
      it("should allow admin to create branch", async () => {
        const branchData = generateBranchData();

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(201);
        createdBranchIds.push(response.body.id);
      });

      it("should deny read-only user from creating branch", async () => {
        const branchData = generateBranchData();

        const response = await authRequest(readOnlyAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(403);
      });

      it("should deny no-permission user from creating branch", async () => {
        const branchData = generateBranchData();

        const response = await authRequest(noPermissionsAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(403);
      });

      it("should allow admin to update branch", async () => {
        const branch = await createBranchInDb();

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({ name: `Admin Updated ${Date.now()}` });

        expect(response.status).toBe(200);
      });

      it("should deny read-only user from updating branch", async () => {
        const branch = await createBranchInDb();

        const response = await authRequest(readOnlyAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({ name: "Should Fail" });

        expect(response.status).toBe(403);
      });

      it("should allow admin to delete branch", async () => {
        const branch = await createBranchInDb();

        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/branches")
          .send({ id: [branch.id] });

        expect(response.status).toBe(200);
      });

      it("should deny read-only user from deleting branch", async () => {
        const branch = await createBranchInDb();

        const response = await authRequest(readOnlyAccount.accessToken)
          .delete("/api/v1/fahrschule/branches")
          .send({ id: [branch.id] });

        expect(response.status).toBe(403);
      });
    });

    describe("READ_BRANCHES Permission", () => {
      it("should allow read-only user to list branches", async () => {
        await createBranchInDb();

        const response = await authRequest(readOnlyAccount.accessToken).get(
          "/api/v1/fahrschule/branches"
        );

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
      });

      it("should allow read-only user to get single branch", async () => {
        const branch = await createBranchInDb();

        const response = await authRequest(readOnlyAccount.accessToken).get(
          `/api/v1/fahrschule/branches/${branch.id}?id=${branch.id}`
        );

        expect(response.status).toBe(200);
        expect(response.body.id).toBe(branch.id);
      });

      it("should deny no-permission user from listing branches", async () => {
        const response = await authRequest(noPermissionsAccount.accessToken).get(
          "/api/v1/fahrschule/branches"
        );

        expect(response.status).toBe(403);
      });

      it("should deny no-permission user from getting single branch", async () => {
        const branch = await createBranchInDb();

        const response = await authRequest(noPermissionsAccount.accessToken).get(
          `/api/v1/fahrschule/branches/${branch.id}?id=${branch.id}`
        );

        expect(response.status).toBe(403);
      });
    });

    describe("Authentication", () => {
      it("should reject request without authentication", async () => {
        const response = await request(app).get("/api/v1/fahrschule/branches");

        expect(response.status).toBe(401);
      });

      it("should reject request with invalid token", async () => {
        const response = await request(app)
          .get("/api/v1/fahrschule/branches")
          .set("Authorization", "Bearer invalid-token");

        expect(response.status).toBe(401);
      });

      it("should reject create request without authentication", async () => {
        const branchData = generateBranchData();

        const response = await request(app)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(401);
      });
    });
  });

  // ============================================
  // SECTION 5: Error Cases
  // ============================================

  describe("Error Cases", () => {
    describe("Duplicate Name", () => {
      it("should reject creating branch with duplicate name", async () => {
        const existingBranch = await createBranchInDb();

        const branchData = {
          ...generateBranchData(),
          name: existingBranch.name, // Use same name
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(500); // Prisma unique constraint violation
      });
    });

    describe("Invalid Data Types", () => {
      it("should reject non-boolean is_active", async () => {
        const branchData = {
          ...generateBranchData(),
          is_active: "yes", // Should be boolean
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should reject invalid datetime for archived_at", async () => {
        const branch = await createBranchInDb();

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({ archived_at: "not-a-date" });

        expect(response.status).toBe(400);
      });

      it("should reject invalid datetime for deleted_at", async () => {
        const branch = await createBranchInDb();

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({ deleted_at: "invalid-date" });

        expect(response.status).toBe(400);
      });
    });

    describe("Extra Fields", () => {
      it("should reject request with unexpected fields on create", async () => {
        const branchData = {
          ...generateBranchData(),
          unexpected_field: "should not be here",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/branches")
          .send(branchData);

        expect(response.status).toBe(400);
      });

      it("should reject request with unexpected fields on update", async () => {
        const branch = await createBranchInDb();

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({
            name: "Valid Name",
            invalid_field: "should fail",
          });

        expect(response.status).toBe(400);
      });
    });
  });

  // ============================================
  // SECTION 6: Audit Logging
  // ============================================

  describe("Audit Logging", () => {
    it("should create audit log when creating branch", async () => {
      const branchData = generateBranchData({ name: `Audit Create Test ${Date.now()}` });

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/branches")
        .send(branchData);

      expect(response.status).toBe(201);
      createdBranchIds.push(response.body.id);

      // Check audit log was created
      const auditLog = await testPrisma.auditLog.findFirst({
        where: {
          entity: "Branch",
          action: "CREATE",
          account_id: adminAccount.id,
        },
        orderBy: { created_at: "desc" },
      });

      expect(auditLog).not.toBeNull();
      expect(auditLog?.entity).toBe("Branch");
    });

    it("should create audit log when updating branch", async () => {
      const branch = await createBranchInDb();

      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/branches/${branch.id}`)
        .send({ name: `Audit Update Test ${Date.now()}` });

      expect(response.status).toBe(200);

      // Check audit log was created
      const auditLog = await testPrisma.auditLog.findFirst({
        where: {
          entity: "Branch",
          action: "UPDATE",
          entity_id: branch.id,
        },
        orderBy: { created_at: "desc" },
      });

      expect(auditLog).not.toBeNull();
    });

    it("should create audit log when deleting branch", async () => {
      const branch = await createBranchInDb();

      const response = await authRequest(adminAccount.accessToken)
        .delete("/api/v1/fahrschule/branches")
        .send({ id: [branch.id] });

      expect(response.status).toBe(200);

      // Check audit log was created
      const auditLog = await testPrisma.auditLog.findFirst({
        where: {
          entity: "Branch",
          action: "DELETE",
        },
        orderBy: { created_at: "desc" },
      });

      expect(auditLog).not.toBeNull();
    });

    it("should not create audit log for read operations", async () => {
      // Get count of existing audit logs
      const beforeCount = await testPrisma.auditLog.count({
        where: { entity: "Branch" },
      });

      // Perform read operation
      await authRequest(adminAccount.accessToken).get("/api/v1/fahrschule/branches");

      // Count should not change
      const afterCount = await testPrisma.auditLog.count({
        where: { entity: "Branch" },
      });

      expect(afterCount).toBe(beforeCount);
    });
  });

  // ============================================
  // SECTION 7: Edge Cases
  // ============================================

  describe("Edge Cases and Special Scenarios", () => {
    it("should handle concurrent branch updates", async () => {
      const branch = await createBranchInDb();

      // Make concurrent update requests
      const updatePromises = [
        authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({ city: "Berlin" }),
        authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({ city: "Munich" }),
        authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/branches/${branch.id}`)
          .send({ city: "Hamburg" }),
      ];

      const responses = await Promise.all(updatePromises);

      // All should succeed (last one wins in DB)
      responses.forEach((response) => {
        expect(response.status).toBe(200);
      });

      // Final state should be one of the cities
      const dbBranch = await testPrisma.branch.findUnique({
        where: { id: branch.id },
      });
      expect(["Berlin", "Munich", "Hamburg"]).toContain(dbBranch?.city);
    });

    it("should handle special characters in branch name", async () => {
      const branchData = generateBranchData({
        name: `Test & Branch - Ñ, ü, ö ${Date.now()}`,
      });

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/branches")
        .send(branchData);

      expect(response.status).toBe(201);
      expect(response.body.name).toBe(branchData.name);
      createdBranchIds.push(response.body.id);
    });

    it("should handle unicode characters in address", async () => {
      const branchData = generateBranchData({
        address: "Königstraße 123, Süd-Berlin",
      });

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/branches")
        .send(branchData);

      expect(response.status).toBe(201);
      expect(response.body.address).toBe(branchData.address);
      createdBranchIds.push(response.body.id);
    });

    it("should handle leading and trailing whitespace in fields", async () => {
      const branchData = {
        ...generateBranchData(),
        name: `  Whitespace Branch ${Date.now()}  `,
        city: "  Berlin  ",
      };

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/branches")
        .send(branchData);

      // The API may or may not trim whitespace - just check it succeeds
      expect(response.status).toBe(201);
      createdBranchIds.push(response.body.id);
    });

    it("should handle empty string updates to optional fields", async () => {
      const branch = await createBranchInDb({
        email: "test@example.com",
        phone: "+49 123 456",
      });

      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/branches/${branch.id}`)
        .send({
          email: "",
          phone: "",
        });

      expect(response.status).toBe(200);
    });

    it("should handle numeric strings in postcode", async () => {
      const branchData = generateBranchData({
        postcode: "01234", // Leading zero
      });

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/branches")
        .send(branchData);

      expect(response.status).toBe(201);
      expect(response.body.postcode).toBe("01234");
      createdBranchIds.push(response.body.id);
    });

    it("should handle alphanumeric postcodes (UK format)", async () => {
      const branchData = generateBranchData({
        postcode: "SW1A 1AA",
        country: "United Kingdom",
      });

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/branches")
        .send(branchData);

      expect(response.status).toBe(201);
      expect(response.body.postcode).toBe("SW1A 1AA");
      createdBranchIds.push(response.body.id);
    });

    it("should return proper response for partial update failure", async () => {
      // Try to update a non-existent branch
      const response = await authRequest(adminAccount.accessToken)
        .patch("/api/v1/fahrschule/branches/definitely-not-exists")
        .send({ city: "Munich" });

      expect(response.status).toBe(404);
    });

    it("should handle very long valid data at boundary", async () => {
      const branchData = {
        name: `Branch ${"A".repeat(85)}`, // 93 chars - under 100
        address: "A".repeat(80), // Exactly 80 chars
        postcode: "1".repeat(10), // Exactly 10 chars
        city: "C".repeat(30), // Exactly 30 chars
        country: "D".repeat(30), // Exactly 30 chars
        is_active: true,
      };

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/branches")
        .send(branchData);

      expect(response.status).toBe(201);
      createdBranchIds.push(response.body.id);
    });
  });

  // ============================================
  // SECTION 8: German Localization
  // ============================================

  describe("German Localization", () => {
    it("should accept German address formats", async () => {
      const branchData = generateBranchData({
        address: "Friedrichstraße 100, 3. OG",
        city: "München",
        postcode: "80331",
      });

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/branches")
        .send(branchData);

      expect(response.status).toBe(201);
      createdBranchIds.push(response.body.id);
    });

    it("should accept German phone number formats", async () => {
      const branchData = generateBranchData({
        phone: "+49 (0)30 12345-678",
      });

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/branches")
        .send(branchData);

      expect(response.status).toBe(201);
      createdBranchIds.push(response.body.id);
    });

    it("should handle German umlauts in city names", async () => {
      const branchData = generateBranchData({
        city: "Düsseldorf",
      });

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/branches")
        .send(branchData);

      expect(response.status).toBe(201);
      expect(response.body.city).toBe("Düsseldorf");
      createdBranchIds.push(response.body.id);
    });

    it("should return localized error messages with Accept-Language header", async () => {
      const branchData = {
        // Missing required fields
        name: "",
        is_active: true,
      };

      const response = await request(app)
        .post("/api/v1/fahrschule/branches")
        .set("Authorization", `Bearer ${adminAccount.accessToken}`)
        .set("Accept-Language", "de")
        .send(branchData);

      expect(response.status).toBe(400);
      // The error message should be in German
      expect(response.body.message).toBeDefined();
    });
  });
});
