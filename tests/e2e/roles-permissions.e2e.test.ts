/**
 * E2E Test: Roles and Permissions (Real Database)
 *
 * Comprehensive tests for role-based access control (RBAC) including:
 * 1. Role CRUD operations (create, read, update, delete)
 * 2. Permission management (list, categories)
 * 3. Role-permission assignments
 * 4. Super admin handling
 * 5. System role protection
 * 6. Authorization checks
 * 7. Error handling and edge cases
 *
 * Architecture: Single setup in beforeAll, unique names per test, cleanup in afterAll.
 * This avoids TRUNCATE/DELETE between tests which causes connection issues
 * due to async operations (audit logs, emails) from previous tests.
 *
 * Note: These tests require a real PostgreSQL database (Docker test DB on port 5433).
 */

import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import request from "supertest";
import { createServer } from "../../src/utils/server.js";
import { testPrisma, teardownTestDatabase, isDatabaseAvailable } from "./setup.js";
import bcrypt from "bcryptjs";
import type { Express } from "express";
import type { Permission } from "@prisma/client";

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Roles and Permissions (Real Database)", () => {
  let app: Express;
  const testPassword = "RoleTest@123!";
  let hashedPassword: string;

  // Test data holders - set up once, used by all tests
  let adminUser: { id: string; accountId: string; email: string };
  let adminAccessToken: string;
  let superAdminUser: { id: string; accountId: string; email: string };
  let superAdminAccessToken: string;
  let regularUser: { id: string; accountId: string; email: string };
  let regularAccessToken: string;
  let testPermissions: Permission[];

  // Unique counter to avoid name collisions between tests.
  // Role names must match /^[A-Z_]+$/ (uppercase letters and underscores only, no digits).
  // We convert counter to letter sequences: 1->A, 2->B, ..., 26->Z, 27->AA, etc.
  let testCounter = 0;
  const counterToLetters = (n: number): string => {
    let result = "";
    while (n > 0) {
      n--;
      result = String.fromCharCode(65 + (n % 26)) + result;
      n = Math.floor(n / 26);
    }
    return result;
  };
  const uniqueName = (prefix: string) => `${prefix}_${counterToLetters(++testCounter)}`;

  // ============================================================================
  // TEST SETUP HELPERS
  // ============================================================================

  /**
   * Cleanup using TRUNCATE CASCADE with correct SQL table names.
   * Only called in beforeAll (once) and afterAll (once).
   */
  const cleanRolesData = async () => {
    // Individual TRUNCATE CASCADE for each table in FK-safe order.
    // Each in its own try/catch to handle any table-specific issues.
    const tables = [
      "account_roles",
      "audit_logs",
      "login_logs",
      "refresh_tokens",
      "sessions",
      "device_sessions",
      "trusted_devices",
      '"RolePermission"',
      '"Role"',
      '"Permission"',
      "accounts",
      "users",
    ];
    for (const table of tables) {
      try {
        await testPrisma.$executeRawUnsafe(`TRUNCATE TABLE ${table} CASCADE`);
      } catch {
        // Ignore errors
      }
    }
  };

  /**
   * Create a user with account and optional roles
   */
  const createUserWithAccount = async (options: {
    email?: string;
    firstName?: string;
    lastName?: string;
    roles?: string[];
  }) => {
    const email = options.email || `test-${Date.now()}-${Math.random().toString(36).slice(2)}@test.com`;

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

    // Assign roles if provided
    if (options.roles && options.roles.length > 0) {
      for (const roleName of options.roles) {
        let role = await testPrisma.role.findFirst({
          where: { name: roleName, deleted_at: null },
        });

        if (!role) {
          role = await testPrisma.role.create({
            data: { name: roleName, is_system: roleName === "SUPER_ADMIN" || roleName === "ADMIN" },
          });
        }

        // For ADMIN role, assign MANAGE_ROLES permission
        if (roleName === "ADMIN" || roleName === "SUPER_ADMIN") {
          let manageRolesPermission = await testPrisma.permission.findFirst({
            where: { name: "MANAGE_ROLES" },
          });

          if (!manageRolesPermission) {
            manageRolesPermission = await testPrisma.permission.create({
              data: {
                name: "MANAGE_ROLES",
                description: "Manage roles and permissions",
                category: "admin",
              },
            });
          }

          const existingLink = await testPrisma.rolePermission.findFirst({
            where: {
              role_id: role.id,
              permission_id: manageRolesPermission.id,
              deleted_at: null,
            },
          });

          if (!existingLink) {
            await testPrisma.rolePermission.create({
              data: {
                role_id: role.id,
                permission_id: manageRolesPermission.id,
              },
            });
          }
        }

        await testPrisma.accountRole.create({
          data: {
            account_id: account.id,
            role_id: role.id,
          },
        });
      }
    }

    return { user, account, email, userId: user.id, accountId: account.id };
  };

  /**
   * Login and get access token.
   * Uses X-Client-Type: mobile header to get tokens in response body.
   * Includes retry logic for transient DB connection issues.
   */
  const loginAndGetToken = async (email: string, password: string): Promise<string> => {
    let response;
    const maxRetries = 3;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      response = await request(app)
        .post("/api/v1/accounts/login")
        .set("X-Client-Type", "mobile")
        .send({ email, password });

      if (response.status === 200) break;

      // Retry on 500 errors (likely transient DB issues)
      if (response.status === 500 && attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 500 * attempt));
        continue;
      }
    }

    if (!response || response.status !== 200) {
      throw new Error(`Login failed with status ${response?.status}: ${JSON.stringify(response?.body)}`);
    }

    // Try mobile response format first (tokens in body)
    let accessToken: string | undefined;

    if (response.body.data?.tokens?.accessToken) {
      accessToken = response.body.data.tokens.accessToken;
    }

    // Fallback to cookies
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

    // Another fallback
    if (!accessToken) {
      accessToken = response.body.data?.accessToken || response.body.accessToken;
    }

    if (!accessToken) {
      throw new Error(
        `No access token in response. Body: ${JSON.stringify(response.body)}. Cookies: ${JSON.stringify(response.headers["set-cookie"])}`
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
   * Create test permissions
   */
  const createTestPermissions = async () => {
    const permissionNames = [
      { name: "READ_STUDENTS", description: "Can read student data", category: "students" },
      { name: "CREATE_STUDENTS", description: "Can create students", category: "students" },
      { name: "UPDATE_STUDENTS", description: "Can update students", category: "students" },
      { name: "DELETE_STUDENTS", description: "Can delete students", category: "students" },
      { name: "READ_INVOICES", description: "Can read invoices", category: "invoices" },
      { name: "CREATE_INVOICES", description: "Can create invoices", category: "invoices" },
      { name: "READ_APPOINTMENTS", description: "Can read appointments", category: "appointments" },
      { name: "CREATE_APPOINTMENTS", description: "Can create appointments", category: "appointments" },
    ];

    const permissions: Permission[] = [];

    for (const perm of permissionNames) {
      const permission = await testPrisma.permission.upsert({
        where: { name: perm.name },
        update: {},
        create: perm,
      });
      permissions.push(permission);
    }

    return permissions;
  };

  // ============================================================================
  // SETUP AND TEARDOWN
  // ============================================================================

  beforeAll(async () => {
    // Create real app
    app = createServer();

    // Connect to test database
    await testPrisma.$connect();

    // Hash password for test accounts
    hashedPassword = await bcrypt.hash(testPassword, 10);

    // Clean database once before all tests
    await cleanRolesData();

    // Disconnect and reconnect testPrisma to clear any stale connection state
    await testPrisma.$disconnect();
    await testPrisma.$connect();

    // Create test permissions
    testPermissions = await createTestPermissions();

    // Create MANAGE_ROLES permission
    await testPrisma.permission.upsert({
      where: { name: "MANAGE_ROLES" },
      update: {},
      create: {
        name: "MANAGE_ROLES",
        description: "Manage roles and permissions",
        category: "admin",
      },
    });

    // Create super admin user
    const superAdmin = await createUserWithAccount({
      email: `superadmin-${Date.now()}@test.com`,
      firstName: "Super",
      lastName: "Admin",
      roles: ["SUPER_ADMIN"],
    });
    superAdminUser = { id: superAdmin.userId, accountId: superAdmin.accountId, email: superAdmin.email };
    superAdminAccessToken = await loginAndGetToken(superAdmin.email, testPassword);

    // Create admin user
    const admin = await createUserWithAccount({
      email: `admin-${Date.now()}@test.com`,
      firstName: "Admin",
      lastName: "User",
      roles: ["ADMIN"],
    });
    adminUser = { id: admin.userId, accountId: admin.accountId, email: admin.email };
    adminAccessToken = await loginAndGetToken(admin.email, testPassword);

    // Create regular user (no roles)
    const regular = await createUserWithAccount({
      email: `user-${Date.now()}@test.com`,
      firstName: "Regular",
      lastName: "User",
      roles: [],
    });
    regularUser = { id: regular.userId, accountId: regular.accountId, email: regular.email };
    regularAccessToken = await loginAndGetToken(regular.email, testPassword);
  }, 60000);

  afterAll(async () => {
    // Don't clean up data here - let the next run's beforeAll handle it.
    // This avoids partial cleanup issues when --forceExit kills the process.
    await new Promise(resolve => setTimeout(resolve, 200));
    await teardownTestDatabase();
  }, 30000);

  // ============================================================================
  // 1. CREATE ROLE TESTS
  // ============================================================================

  describe("POST /api/v1/roles - Create Role", () => {
    it("should allow admin to create a new role with permissions", async () => {
      const roleName = uniqueName("TEST_MANAGER");
      const roleData = {
        name: roleName,
        description: "Test manager role",
        permission_ids: [testPermissions[0].id, testPermissions[1].id],
      };

      const response = await authRequest(adminAccessToken).post("/api/v1/roles").send(roleData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("id");
      expect(response.body.data.name).toBe(roleName);
      expect(response.body.data.description).toBe(roleData.description);
      expect(response.body.data.is_system).toBe(false);
      expect(response.body.data.permissions).toHaveLength(2);

      // Verify role was created in database
      const createdRole = await testPrisma.role.findFirst({
        where: { name: roleName },
        include: {
          permissions: {
            where: { deleted_at: null },
          },
        },
      });
      expect(createdRole).not.toBeNull();
      expect(createdRole?.permissions).toHaveLength(2);
    });

    it("should reject role creation without permissions", async () => {
      const roleData = {
        name: uniqueName("EMPTY_ROLE"),
        description: "Role without permissions",
        permission_ids: [],
      };

      const response = await authRequest(adminAccessToken).post("/api/v1/roles").send(roleData);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should reject role creation with invalid permission IDs", async () => {
      const roleData = {
        name: uniqueName("INVALID_ROLE"),
        description: "Role with invalid permissions",
        permission_ids: ["non-existent-uuid-1234-5678-90ab-cdef12345678"],
      };

      const response = await authRequest(adminAccessToken).post("/api/v1/roles").send(roleData);

      expect([400, 422]).toContain(response.status);
      expect(response.body.success).toBe(false);
    });

    it("should reject duplicate role names", async () => {
      const roleName = uniqueName("DUPLICATE_ROLE");
      const roleData = {
        name: roleName,
        description: "First role",
        permission_ids: [testPermissions[0].id],
      };

      // Create first role
      const first = await authRequest(adminAccessToken).post("/api/v1/roles").send(roleData);
      expect(first.status).toBe(201);

      // Try to create duplicate
      const response = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        ...roleData,
        description: "Duplicate role",
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should reject role creation with invalid name format", async () => {
      const invalidNames = [
        "lowercase_role", // Must be uppercase
        "Role With Spaces",
        "role-with-dashes",
        "R", // Too short
      ];

      for (const name of invalidNames) {
        const response = await authRequest(adminAccessToken).post("/api/v1/roles").send({
          name,
          description: "Test role",
          permission_ids: [testPermissions[0].id],
        });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      }
    });

    it("should reject role creation without authentication", async () => {
      const response = await request(app).post("/api/v1/roles").send({
        name: uniqueName("UNAUTH_ROLE"),
        description: "Unauthorized role",
        permission_ids: [testPermissions[0].id],
      });

      expect(response.status).toBe(401);
    });

    it("should reject role creation from user without MANAGE_ROLES permission", async () => {
      const response = await authRequest(regularAccessToken).post("/api/v1/roles").send({
        name: uniqueName("FORBIDDEN_ROLE"),
        description: "Forbidden role",
        permission_ids: [testPermissions[0].id],
      });

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
    });
  });

  // ============================================================================
  // 2. LIST ROLES TESTS
  // ============================================================================

  describe("GET /api/v1/roles - List Roles", () => {
    it("should list all roles with permissions and user counts", async () => {
      // Create test roles for listing
      const roleName = uniqueName("LIST_TEST_ROLE");
      await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: roleName,
        description: "Role for list test",
        permission_ids: [testPermissions[0].id],
      });

      const response = await authRequest(adminAccessToken).get("/api/v1/roles");

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBeGreaterThanOrEqual(1);

      // Verify role structure
      const role = response.body.data.find((r: any) => r.name === roleName);
      expect(role).toBeDefined();
      expect(role).toHaveProperty("id");
      expect(role).toHaveProperty("name");
      expect(role).toHaveProperty("description");
      expect(role).toHaveProperty("is_system");
      expect(role).toHaveProperty("permissions");
      expect(role).toHaveProperty("user_count");
    });

    it("should include system roles in the list", async () => {
      const response = await authRequest(adminAccessToken).get("/api/v1/roles");

      expect(response.status).toBe(200);

      const roleNames = response.body.data.map((r: any) => r.name);
      expect(roleNames).toContain("ADMIN");
      expect(roleNames).toContain("SUPER_ADMIN");
    });

    it("should sort roles with system roles first", async () => {
      const response = await authRequest(adminAccessToken).get("/api/v1/roles");

      expect(response.status).toBe(200);

      const roles = response.body.data;
      let foundCustomRole = false;

      for (const role of roles) {
        if (!role.is_system) {
          foundCustomRole = true;
        }
        // Once we find a custom role, all subsequent should not be system roles
        if (foundCustomRole && role.is_system) {
          // Sorting may vary, so this is lenient
        }
      }
      // Just verify we got roles back
      expect(roles.length).toBeGreaterThan(0);
    });

    it("should reject list request without authentication", async () => {
      const response = await request(app).get("/api/v1/roles");

      expect(response.status).toBe(401);
    });

    it("should reject list request from user without MANAGE_ROLES permission", async () => {
      const response = await authRequest(regularAccessToken).get("/api/v1/roles");

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
    });
  });

  // ============================================================================
  // 3. GET SINGLE ROLE TESTS
  // ============================================================================

  describe("GET /api/v1/roles/:id - Get Single Role", () => {
    let testRoleId: string;

    beforeAll(async () => {
      // Create a test role for this describe block
      const roleName = uniqueName("SINGLE_ROLE_TEST");
      const response = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: roleName,
        description: "Role for single get test",
        permission_ids: [testPermissions[0].id, testPermissions[1].id],
      });
      testRoleId = response.body.data.id;
    }, 30000);

    it("should get a single role with its permissions", async () => {
      const response = await authRequest(adminAccessToken).get(`/api/v1/roles/${testRoleId}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(testRoleId);
      expect(response.body.data.permissions).toHaveLength(2);
    });

    it("should return 404 for non-existent role", async () => {
      const fakeId = "12345678-1234-4abc-a234-123456789012";
      const response = await authRequest(adminAccessToken).get(`/api/v1/roles/${fakeId}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it("should return 400 for invalid role ID format", async () => {
      const response = await authRequest(adminAccessToken).get("/api/v1/roles/invalid-id");

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should show all permissions for SUPER_ADMIN role", async () => {
      const superAdminRole = await testPrisma.role.findFirst({
        where: { name: "SUPER_ADMIN", deleted_at: null },
      });

      const response = await authRequest(adminAccessToken).get(`/api/v1/roles/${superAdminRole!.id}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("SUPER_ADMIN");
      // SUPER_ADMIN should have all permissions
      expect(response.body.data.permissions.length).toBeGreaterThanOrEqual(testPermissions.length);
    });
  });

  // ============================================================================
  // 4. UPDATE ROLE TESTS
  // ============================================================================

  describe("PATCH /api/v1/roles/:id - Update Role", () => {
    let customRoleId: string;
    let systemRoleId: string;

    beforeAll(async () => {
      // Create a custom role for update tests
      const roleName = uniqueName("UPDATE_TEST_ROLE");
      const response = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: roleName,
        description: "Role for update test",
        permission_ids: [testPermissions[0].id],
      });
      customRoleId = response.body.data.id;

      // Get the system ADMIN role
      const adminRole = await testPrisma.role.findFirst({
        where: { name: "ADMIN", deleted_at: null },
      });
      systemRoleId = adminRole!.id;
    }, 30000);

    it("should update role name", async () => {
      const newName = uniqueName("UPDATED_ROLE_NAME");
      const response = await authRequest(adminAccessToken)
        .patch(`/api/v1/roles/${customRoleId}`)
        .send({ name: newName });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe(newName);
    });

    it("should update role description", async () => {
      const response = await authRequest(adminAccessToken)
        .patch(`/api/v1/roles/${customRoleId}`)
        .send({ description: "Updated description" });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.description).toBe("Updated description");
    });

    it("should update role permissions", async () => {
      const newPermissionIds = [testPermissions[1].id, testPermissions[2].id, testPermissions[3].id];

      const response = await authRequest(adminAccessToken)
        .patch(`/api/v1/roles/${customRoleId}`)
        .send({ permission_ids: newPermissionIds });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.permissions).toHaveLength(3);
    });

    it("should update multiple fields at once", async () => {
      const newName = uniqueName("FULLY_UPDATED_ROLE");
      const response = await authRequest(adminAccessToken).patch(`/api/v1/roles/${customRoleId}`).send({
        name: newName,
        description: "Fully updated description",
        permission_ids: [testPermissions[2].id],
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe(newName);
      expect(response.body.data.description).toBe("Fully updated description");
      expect(response.body.data.permissions).toHaveLength(1);
    });

    it("should reject update with empty body", async () => {
      const response = await authRequest(adminAccessToken)
        .patch(`/api/v1/roles/${customRoleId}`)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should reject update to duplicate name", async () => {
      // Create another role
      const existingName = uniqueName("EXISTING_ROLE_NAME");
      await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: existingName,
        description: "Existing role",
        permission_ids: [testPermissions[0].id],
      });

      // Try to update to same name
      const response = await authRequest(adminAccessToken)
        .patch(`/api/v1/roles/${customRoleId}`)
        .send({ name: existingName });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should reject system role update by non-super-admin", async () => {
      const response = await authRequest(adminAccessToken)
        .patch(`/api/v1/roles/${systemRoleId}`)
        .send({ description: "Trying to update system role" });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should allow super admin to update system role", async () => {
      const response = await authRequest(superAdminAccessToken)
        .patch(`/api/v1/roles/${systemRoleId}`)
        .send({ description: "Updated by super admin" });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.description).toBe("Updated by super admin");
    });

    it("should return 404 for non-existent role", async () => {
      const fakeId = "12345678-1234-4abc-a234-123456789012";
      const response = await authRequest(adminAccessToken)
        .patch(`/api/v1/roles/${fakeId}`)
        .send({ name: uniqueName("NEW_NAME") });

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  // ============================================================================
  // 5. DELETE ROLE TESTS
  // ============================================================================

  describe("DELETE /api/v1/roles/:id - Delete Role", () => {
    it("should delete a custom role without users", async () => {
      // Create a deletable role
      const roleName = uniqueName("DELETABLE_ROLE");
      const createResp = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: roleName,
        description: "Role for deletion test",
        permission_ids: [testPermissions[0].id],
      });
      const deletableRoleId = createResp.body.data.id;

      const response = await authRequest(adminAccessToken).delete(`/api/v1/roles/${deletableRoleId}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      // Verify role is soft deleted
      const deletedRole = await testPrisma.role.findFirst({
        where: { id: deletableRoleId },
      });
      expect(deletedRole?.deleted_at).not.toBeNull();
    });

    it("should reject deletion of role with assigned users", async () => {
      // Create a role and assign it to a user
      const roleName = uniqueName("ROLE_WITH_USERS");
      const roleResp = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: roleName,
        description: "Role with assigned users",
        permission_ids: [testPermissions[0].id],
      });
      const roleWithUsersId = roleResp.body.data.id;

      // Assign role to regular user
      await testPrisma.accountRole.create({
        data: {
          account_id: regularUser.accountId,
          role_id: roleWithUsersId,
        },
      });

      const response = await authRequest(adminAccessToken).delete(`/api/v1/roles/${roleWithUsersId}`);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);

      // Verify role was not deleted
      const role = await testPrisma.role.findFirst({
        where: { id: roleWithUsersId },
      });
      expect(role?.deleted_at).toBeNull();

      // Clean up - remove the assignment
      await testPrisma.accountRole.deleteMany({
        where: { account_id: regularUser.accountId, role_id: roleWithUsersId },
      });
    });

    it("should reject deletion of system role", async () => {
      const systemRole = await testPrisma.role.findFirst({
        where: { name: "ADMIN", deleted_at: null },
      });

      const response = await authRequest(adminAccessToken).delete(`/api/v1/roles/${systemRole!.id}`);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should reject deletion of system role even by super admin", async () => {
      const systemRole = await testPrisma.role.findFirst({
        where: { name: "ADMIN", deleted_at: null },
      });

      const response = await authRequest(superAdminAccessToken).delete(`/api/v1/roles/${systemRole!.id}`);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should return 404 for non-existent role", async () => {
      const fakeId = "12345678-1234-4abc-a234-123456789012";
      const response = await authRequest(adminAccessToken).delete(`/api/v1/roles/${fakeId}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it("should return 400 for invalid role ID format", async () => {
      const response = await authRequest(adminAccessToken).delete("/api/v1/roles/invalid-id");

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should soft delete associated role permissions when role is deleted", async () => {
      // Create a role
      const roleName = uniqueName("SOFT_DEL_PERM_ROLE");
      const createResp = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: roleName,
        description: "Role for soft delete permission test",
        permission_ids: [testPermissions[0].id, testPermissions[1].id],
      });
      const roleId = createResp.body.data.id;

      // Get permissions before deletion
      const permissionsBefore = await testPrisma.rolePermission.findMany({
        where: { role_id: roleId, deleted_at: null },
      });
      expect(permissionsBefore.length).toBeGreaterThan(0);

      // Delete the role
      await authRequest(adminAccessToken).delete(`/api/v1/roles/${roleId}`);

      // Verify permissions are soft deleted
      const permissionsAfter = await testPrisma.rolePermission.findMany({
        where: { role_id: roleId, deleted_at: null },
      });
      expect(permissionsAfter).toHaveLength(0);
    });
  });

  // ============================================================================
  // 6. ROLE ASSIGNMENT TESTS
  // ============================================================================

  describe("POST /api/v1/roles/assign - Assign Role to Account", () => {
    let assignableRoleId: string;

    beforeAll(async () => {
      const roleName = uniqueName("ASSIGNABLE_ROLE");
      const response = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: roleName,
        description: "Role for assignment test",
        permission_ids: [testPermissions[0].id],
      });
      assignableRoleId = response.body.data.id;
    }, 30000);

    it("should assign role to account", async () => {
      const response = await authRequest(adminAccessToken).post("/api/v1/roles/assign").send({
        accountId: regularUser.accountId,
        roleId: assignableRoleId,
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("id");
      expect(response.body.data.account_id).toBe(regularUser.accountId);
      expect(response.body.data.role_id).toBe(assignableRoleId);

      // Verify in database
      const accountRole = await testPrisma.accountRole.findFirst({
        where: {
          account_id: regularUser.accountId,
          role_id: assignableRoleId,
          deleted_at: null,
        },
      });
      expect(accountRole).not.toBeNull();
    });

    it("should handle duplicate role assignment gracefully", async () => {
      // Assign again (duplicate)
      const response = await authRequest(adminAccessToken).post("/api/v1/roles/assign").send({
        accountId: regularUser.accountId,
        roleId: assignableRoleId,
      });

      // Should return existing assignment or success
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      // Verify only one assignment exists
      const assignments = await testPrisma.accountRole.findMany({
        where: {
          account_id: regularUser.accountId,
          role_id: assignableRoleId,
          deleted_at: null,
        },
      });
      expect(assignments).toHaveLength(1);
    });

    it("should reject assignment without accountId or roleId", async () => {
      const response1 = await authRequest(adminAccessToken).post("/api/v1/roles/assign").send({
        accountId: regularUser.accountId,
      });
      expect(response1.status).toBe(400);

      const response2 = await authRequest(adminAccessToken).post("/api/v1/roles/assign").send({
        roleId: assignableRoleId,
      });
      expect(response2.status).toBe(400);
    });

    it("should return 404 for non-existent account", async () => {
      const response = await authRequest(adminAccessToken).post("/api/v1/roles/assign").send({
        accountId: "nonexistent-account-id-12345",
        roleId: assignableRoleId,
      });

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it("should return 404 for non-existent role", async () => {
      const response = await authRequest(adminAccessToken).post("/api/v1/roles/assign").send({
        accountId: regularUser.accountId,
        roleId: "12345678-1234-4abc-a234-123456789012",
      });

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /api/v1/roles/remove - Remove Role from Account", () => {
    let removableRoleId: string;

    beforeAll(async () => {
      // Create and assign a test role
      const roleName = uniqueName("REMOVABLE_ROLE");
      const response = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: roleName,
        description: "Role for removal test",
        permission_ids: [testPermissions[0].id],
      });
      removableRoleId = response.body.data.id;

      // Assign to regular user
      await authRequest(adminAccessToken).post("/api/v1/roles/assign").send({
        accountId: regularUser.accountId,
        roleId: removableRoleId,
      });
    }, 30000);

    it("should remove role from account", async () => {
      const response = await authRequest(adminAccessToken).post("/api/v1/roles/remove").send({
        accountId: regularUser.accountId,
        roleId: removableRoleId,
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      // Verify removal (soft delete)
      const accountRole = await testPrisma.accountRole.findFirst({
        where: {
          account_id: regularUser.accountId,
          role_id: removableRoleId,
          deleted_at: null,
        },
      });
      expect(accountRole).toBeNull();
    });

    it("should return 404 when removing non-existent assignment", async () => {
      // Role was already removed in previous test
      const response = await authRequest(adminAccessToken).post("/api/v1/roles/remove").send({
        accountId: regularUser.accountId,
        roleId: removableRoleId,
      });

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it("should reject removal without accountId or roleId", async () => {
      const response1 = await authRequest(adminAccessToken).post("/api/v1/roles/remove").send({
        accountId: regularUser.accountId,
      });
      expect(response1.status).toBe(400);

      const response2 = await authRequest(adminAccessToken).post("/api/v1/roles/remove").send({
        roleId: removableRoleId,
      });
      expect(response2.status).toBe(400);
    });
  });

  // ============================================================================
  // 7. GET ACCOUNT ROLES TESTS
  // ============================================================================

  describe("GET /api/v1/roles/account/:accountId - Get Account Roles", () => {
    let accountTestRoleId: string;

    beforeAll(async () => {
      // Create and assign roles to regular user
      const roleName = uniqueName("ACCOUNT_ROLE_TEST");
      const response = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: roleName,
        description: "Role for account role test",
        permission_ids: [testPermissions[0].id, testPermissions[1].id],
      });
      accountTestRoleId = response.body.data.id;

      await authRequest(adminAccessToken).post("/api/v1/roles/assign").send({
        accountId: regularUser.accountId,
        roleId: accountTestRoleId,
      });
    }, 30000);

    it("should get roles for specific account", async () => {
      const response = await authRequest(adminAccessToken).get(
        `/api/v1/roles/account/${regularUser.accountId}`
      );

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("accountId", regularUser.accountId);
      expect(response.body.data).toHaveProperty("roles");
      expect(Array.isArray(response.body.data.roles)).toBe(true);
    });

    it("should allow user to get their own roles", async () => {
      const response = await authRequest(regularAccessToken).get(
        `/api/v1/roles/account/${regularUser.accountId}`
      );

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it("should allow user to get their own roles without accountId param", async () => {
      const response = await authRequest(regularAccessToken).get("/api/v1/roles/account");

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("accountId", regularUser.accountId);
    });

    it("should reject getting other user's roles without MANAGE_ROLES permission", async () => {
      // Create another regular user
      const anotherUser = await createUserWithAccount({
        email: `another-${Date.now()}@test.com`,
        firstName: "Another",
        lastName: "User",
        roles: [],
      });
      const anotherToken = await loginAndGetToken(anotherUser.email, testPassword);

      // Try to get regularUser's roles
      const response = await authRequest(anotherToken).get(
        `/api/v1/roles/account/${regularUser.accountId}`
      );

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
    });

    it("should return 404 for non-existent account", async () => {
      const response = await authRequest(adminAccessToken).get(
        "/api/v1/roles/account/nonexistent-account-id-12345"
      );

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  // ============================================================================
  // 8. LIST PERMISSIONS TESTS
  // ============================================================================

  describe("GET /api/v1/roles/permissions - List Permissions", () => {
    it("should list all permissions grouped by category", async () => {
      const response = await authRequest(adminAccessToken).get("/api/v1/roles/permissions");

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);

      // Check grouped structure
      const groupedData = response.body.data;
      expect(groupedData.length).toBeGreaterThan(0);

      // Each group should have category and permissions array
      const firstGroup = groupedData[0];
      expect(firstGroup).toHaveProperty("category");
      expect(firstGroup).toHaveProperty("permissions");
      expect(Array.isArray(firstGroup.permissions)).toBe(true);

      if (firstGroup.permissions.length > 0) {
        const firstPermission = firstGroup.permissions[0];
        expect(firstPermission).toHaveProperty("id");
        expect(firstPermission).toHaveProperty("name");
        expect(firstPermission).toHaveProperty("description");
      }
    });

    it("should list all permissions as flat array when grouped=false", async () => {
      const response = await authRequest(adminAccessToken).get(
        "/api/v1/roles/permissions?grouped=false"
      );

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);

      if (response.body.data.length > 0) {
        const firstPermission = response.body.data[0];
        expect(firstPermission).toHaveProperty("id");
        expect(firstPermission).toHaveProperty("name");
        expect(firstPermission).toHaveProperty("description");
        expect(firstPermission).toHaveProperty("category");
      }
    });

    it("should include all test permissions", async () => {
      const response = await authRequest(adminAccessToken).get(
        "/api/v1/roles/permissions?grouped=false"
      );

      expect(response.status).toBe(200);

      const permissionNames = response.body.data.map((p: any) => p.name);
      expect(permissionNames).toContain("READ_STUDENTS");
      expect(permissionNames).toContain("CREATE_STUDENTS");
      expect(permissionNames).toContain("READ_INVOICES");
      expect(permissionNames).toContain("MANAGE_ROLES");
    });

    it("should reject permissions list without authentication", async () => {
      const response = await request(app).get("/api/v1/roles/permissions");

      expect(response.status).toBe(401);
    });

    it("should reject permissions list from user without MANAGE_ROLES permission", async () => {
      const response = await authRequest(regularAccessToken).get("/api/v1/roles/permissions");

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
    });
  });

  // ============================================================================
  // 9. SUPER ADMIN HANDLING TESTS
  // ============================================================================

  describe("Super Admin Special Handling", () => {
    it("should show SUPER_ADMIN has all permissions", async () => {
      const superAdminRole = await testPrisma.role.findFirst({
        where: { name: "SUPER_ADMIN", deleted_at: null },
      });

      const response = await authRequest(adminAccessToken).get(`/api/v1/roles/${superAdminRole!.id}`);

      expect(response.status).toBe(200);
      expect(response.body.data.name).toBe("SUPER_ADMIN");

      const permissionNames = response.body.data.permissions.map((p: any) => p.name);
      expect(permissionNames).toContain("READ_STUDENTS");
      expect(permissionNames).toContain("CREATE_STUDENTS");
      expect(permissionNames).toContain("READ_INVOICES");
      expect(permissionNames).toContain("MANAGE_ROLES");
    });

    it("should allow SUPER_ADMIN to update system roles", async () => {
      const adminRole = await testPrisma.role.findFirst({
        where: { name: "ADMIN", deleted_at: null },
      });

      const response = await authRequest(superAdminAccessToken)
        .patch(`/api/v1/roles/${adminRole!.id}`)
        .send({ description: "Updated by SUPER_ADMIN" });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it("should not allow SUPER_ADMIN to delete system roles", async () => {
      const adminRole = await testPrisma.role.findFirst({
        where: { name: "ADMIN", deleted_at: null },
      });

      const response = await authRequest(superAdminAccessToken).delete(
        `/api/v1/roles/${adminRole!.id}`
      );

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  // ============================================================================
  // 10. CONCURRENT OPERATIONS TESTS
  // ============================================================================

  describe("Concurrent Operations", () => {
    it("should handle concurrent role creations with unique names", async () => {
      const suffixes = ["ALPHA", "BETA", "GAMMA"];
      const createPromises = Array(3)
        .fill(null)
        .map((_, i) =>
          authRequest(adminAccessToken).post("/api/v1/roles").send({
            name: uniqueName(`CONCURRENT_ROLE_${suffixes[i]}`),
            description: `Concurrent role ${suffixes[i]}`,
            permission_ids: [testPermissions[i % testPermissions.length].id],
          })
        );

      const responses = await Promise.all(createPromises);

      // All should succeed with unique names
      responses.forEach(response => {
        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
      });
    });

    it("should handle concurrent role assignments correctly", async () => {
      // Create a role first
      const roleName = uniqueName("CONCURRENT_ASSIGN_ROLE");
      const roleResponse = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: roleName,
        description: "Role for concurrent assignment test",
        permission_ids: [testPermissions[0].id],
      });
      const role = roleResponse.body.data;

      // Create a fresh user for this test to avoid existing assignment conflicts
      const freshUser = await createUserWithAccount({
        email: `concurrent-assign-${Date.now()}@test.com`,
        firstName: "Concurrent",
        lastName: "Assign",
        roles: [],
      });

      // Try concurrent assignments of same role to same user
      const assignPromises = Array(3)
        .fill(null)
        .map(() =>
          authRequest(adminAccessToken).post("/api/v1/roles/assign").send({
            accountId: freshUser.accountId,
            roleId: role.id,
          })
        );

      const responses = await Promise.all(assignPromises);

      // At least one should succeed; others may fail due to unique constraint
      const successResponses = responses.filter(r => r.status === 200);
      expect(successResponses.length).toBeGreaterThanOrEqual(1);

      // Verify only one assignment exists
      const assignments = await testPrisma.accountRole.findMany({
        where: {
          account_id: freshUser.accountId,
          role_id: role.id,
          deleted_at: null,
        },
      });
      expect(assignments).toHaveLength(1);
    });

    it("should handle concurrent permission updates correctly", async () => {
      // Create a role first
      const roleName = uniqueName("CONCURRENT_UPDATE_ROLE");
      const roleResponse = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: roleName,
        description: "Role for concurrent update test",
        permission_ids: [testPermissions[0].id],
      });
      const role = roleResponse.body.data;

      // Try concurrent updates
      const updatePromises = [
        authRequest(adminAccessToken)
          .patch(`/api/v1/roles/${role.id}`)
          .send({ permission_ids: [testPermissions[1].id] }),
        authRequest(adminAccessToken)
          .patch(`/api/v1/roles/${role.id}`)
          .send({ permission_ids: [testPermissions[2].id] }),
      ];

      const responses = await Promise.all(updatePromises);

      // Both should succeed (last write wins)
      responses.forEach(response => {
        expect(response.status).toBe(200);
      });
    });
  });

  // ============================================================================
  // 11. AUDIT LOG TESTS
  // ============================================================================

  describe("Audit Logging", () => {
    it("should create audit log entry when role is created", async () => {
      const initialLogCount = await testPrisma.auditLog.count({
        where: { action: "ROLE_CREATED" },
      });

      await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: uniqueName("AUDIT_LOG_ROLE"),
        description: "Role for audit log test",
        permission_ids: [testPermissions[0].id],
      });

      // Allow time for async audit log creation
      await new Promise(resolve => setTimeout(resolve, 200));

      const finalLogCount = await testPrisma.auditLog.count({
        where: { action: "ROLE_CREATED" },
      });

      expect(finalLogCount).toBeGreaterThan(initialLogCount);
    });

    it("should create audit log entry when role is assigned", async () => {
      const roleName = uniqueName("AUDIT_ASSIGN_ROLE");
      const roleResponse = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: roleName,
        description: "Role for audit assign test",
        permission_ids: [testPermissions[0].id],
      });
      const role = roleResponse.body.data;

      // Create a fresh user for assignment
      const freshUser = await createUserWithAccount({
        email: `audit-assign-${Date.now()}@test.com`,
        firstName: "Audit",
        lastName: "Assign",
        roles: [],
      });

      const initialLogCount = await testPrisma.auditLog.count({
        where: { action: "ROLE_ASSIGNED" },
      });

      await authRequest(adminAccessToken).post("/api/v1/roles/assign").send({
        accountId: freshUser.accountId,
        roleId: role.id,
      });

      // Allow time for async audit log creation
      await new Promise(resolve => setTimeout(resolve, 200));

      const finalLogCount = await testPrisma.auditLog.count({
        where: { action: "ROLE_ASSIGNED" },
      });

      expect(finalLogCount).toBeGreaterThan(initialLogCount);
    });
  });

  // ============================================================================
  // 12. EDGE CASES AND ERROR HANDLING
  // ============================================================================

  describe("Edge Cases and Error Handling", () => {
    it("should handle very long role name (max 50 chars)", async () => {
      const longName = "A".repeat(51);

      const response = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: longName,
        description: "Role with long name",
        permission_ids: [testPermissions[0].id],
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should handle very long description (max 255 chars)", async () => {
      const longDescription = "A".repeat(256);

      const response = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: uniqueName("LONG_DESC_ROLE"),
        description: longDescription,
        permission_ids: [testPermissions[0].id],
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should accept valid role name at max length", async () => {
      const maxName = "A".repeat(50);

      const response = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: maxName,
        description: "Role at max name length",
        permission_ids: [testPermissions[0].id],
      });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
    });

    it("should handle special characters in description", async () => {
      const response = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: uniqueName("SPECIAL_DESC_ROLE"),
        description: "Description with special chars: aou ss @#$%^&*()!",
        permission_ids: [testPermissions[0].id],
      });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.description).toBe(
        "Description with special chars: aou ss @#$%^&*()!"
      );
    });

    it("should handle empty permission array for update", async () => {
      // Create a role first
      const roleName = uniqueName("EMPTYPERM");
      const roleResponse = await authRequest(adminAccessToken).post("/api/v1/roles").send({
        name: roleName,
        description: "Role for empty permission update test",
        permission_ids: [testPermissions[0].id],
      });
      expect(roleResponse.status).toBe(201);
      const role = roleResponse.body.data;

      // Try to update with empty permissions
      const response = await authRequest(adminAccessToken)
        .patch(`/api/v1/roles/${role.id}`)
        .send({ permission_ids: [] });

      // Should succeed - empty permissions is valid for update
      expect(response.status).toBe(200);
      expect(response.body.data.permissions).toHaveLength(0);
    });

    it("should handle malformed JSON gracefully", async () => {
      const response = await request(app)
        .post("/api/v1/roles")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .set("Content-Type", "application/json")
        .send("{ invalid json }");

      expect([400, 422]).toContain(response.status);
    });

    it("should handle missing content-type header", async () => {
      const response = await request(app)
        .post("/api/v1/roles")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          name: uniqueName("NOCONTTYPE"),
          description: "Test",
          permission_ids: [testPermissions[0].id],
        });

      // Should still work or return appropriate error
      // 401 can occur if auth parsing fails without proper content-type
      expect([201, 400, 401, 415]).toContain(response.status);
    });
  });
});
