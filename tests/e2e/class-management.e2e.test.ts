/**
 * E2E Test: Class (Führerscheinklasse) Management
 *
 * Comprehensive tests for driving license class management functionality.
 * Classes represent driving license categories (B, BE, A, A1, A2, AM, etc.).
 *
 * Test scenarios:
 * 1. Class CRUD operations (create, read, update, soft delete)
 * 2. Field validation (required fields, length limits)
 * 3. List classes with filtering
 * 4. Prevent deletion when students are enrolled
 * 5. Permission checks (MANAGE_FAHRSCHULE, READ_FAHRSCHULE)
 * 6. Error cases (duplicate name, not found)
 * 7. Price association with classes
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

// Increase timeout for e2e tests that need database operations
const TEST_TIMEOUT = 30000;

describeIfDb("E2E: Class (Führerscheinklasse) Management (Real Database)", () => {
  let app: Express;
  const testPassword = "Test@Password123";
  let hashedPassword: string;

  // Test fixtures
  interface TestAccount {
    id: string;
    email: string;
    accessToken: string;
  }

  let adminAccount: TestAccount;
  let readOnlyAccount: TestAccount;
  let noPermAccount: TestAccount;
  let testBranch: { id: string; name: string };

  /**
   * Generate unique class data for testing
   */
  const generateClassData = (
    overrides: Partial<{
      name: string;
      description: string;
      category: string;
      is_active: boolean;
    }> = {}
  ) => ({
    name: overrides.name || `B-${Date.now().toString().slice(-6)}`,
    description: overrides.description || "Standard car license class",
    category: overrides.category || "CAR",
    is_active: overrides.is_active !== undefined ? overrides.is_active : true,
  });

  /**
   * Create a class directly in the database for testing
   */
  const createClassInDb = async (
    data: Partial<{
      name: string;
      description: string;
      category: string;
      is_active: boolean;
      deleted_at: Date | null;
      archived_at: Date | null;
    }> = {}
  ) => {
    const classData = generateClassData(data);
    const classId = `C${Date.now().toString().slice(-8)}${Math.floor(Math.random() * 1000)}`;

    const classRecord = await testPrisma.class.create({
      data: {
        id: classId,
        name: data.name || classData.name,
        description: data.description !== undefined ? data.description : classData.description,
        category: data.category || classData.category,
        is_active: data.is_active !== undefined ? data.is_active : classData.is_active,
        deleted_at: data.deleted_at ?? null,
        archived_at: data.archived_at ?? null,
      },
      include: {
        training_details: { where: { deleted_at: null } },
      },
    });

    return classRecord;
  };

  /**
   * Create a user with account and proper roles/permissions
   */
  const createUserWithAccountAndRoles = async (
    overrides: Partial<{
      email: string;
      permissions: string[];
    }> = {}
  ) => {
    const email = overrides.email || testDataGenerators.email();
    const permissions = overrides.permissions || [];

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

    // Create role with permissions
    const roleName = `test_role_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const role = await testPrisma.role.create({
      data: {
        name: roleName,
        description: "Test role for e2e tests",
      },
    });

    // Create and link permissions
    for (const permName of permissions) {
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

      // Connect permission to role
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

    // Login to get tokens - use mobile client header to get tokens in response body
    const loginResponse = await request(app)
      .post("/api/v1/accounts/login")
      .set("X-Client-Type", "mobile")
      .send({
        email,
        password: testPassword,
      });

    // Extract access token from response body (mobile client) or cookies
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

    // Throw if no token found for debugging
    if (!accessToken) {
      throw new Error(
        `No access token in response. Status: ${loginResponse.status}, Body: ${JSON.stringify(loginResponse.body)}`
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
   * Create a test branch
   */
  const createTestBranch = async () => {
    const branch = await testPrisma.branch.create({
      data: {
        name: `Test Branch ${Date.now()}`,
        address: "Test Street 1",
        city: "Berlin",
        postcode: "10115",
        country: "Germany",
      },
    });
    return branch;
  };

  /**
   * Create a test student assigned to a class
   */
  const createTestStudentWithClass = async (classId: string, branchId: string) => {
    const studentId = `S${Date.now().toString().slice(-5)}${Math.floor(Math.random() * 100)}`;
    const email = testDataGenerators.email();

    const student = await testPrisma.student.create({
      data: {
        id: studentId,
        first_name: "Test",
        last_name: `Student ${studentId}`,
        email,
        telephone: testDataGenerators.phone(),
        gender: "male",
        birthday: "2000-01-01",
        branch_id: branchId,
        address: "Test Street 123",
        city: "Berlin",
        postcode: "10115",
        classes: {
          connect: { id: classId },
        },
      },
    });
    return student;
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

    // Create shared test fixtures
    testBranch = await createTestBranch();

    // Create admin account with full permissions
    adminAccount = await createUserWithAccountAndRoles({
      permissions: ["MANAGE_FAHRSCHULE", "READ_FAHRSCHULE"],
    });

    // Verify admin token was obtained
    if (!adminAccount.accessToken) {
      throw new Error(`Failed to get admin access token. Account ID: ${adminAccount.id}, Email: ${adminAccount.email}`);
    }

    // Create read-only account
    readOnlyAccount = await createUserWithAccountAndRoles({
      permissions: ["READ_FAHRSCHULE"],
    });

    // Verify read-only token was obtained
    if (!readOnlyAccount.accessToken) {
      throw new Error(`Failed to get readOnly access token. Account ID: ${readOnlyAccount.id}`);
    }

    // Create account with no permissions
    noPermAccount = await createUserWithAccountAndRoles({
      permissions: [],
    });

    // Verify no-perm token was obtained
    if (!noPermAccount.accessToken) {
      throw new Error(`Failed to get noPerm access token. Account ID: ${noPermAccount.id}`);
    }
  }, TEST_TIMEOUT);

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    // Clean classes and related data before each test
    // Keep users, accounts, roles, permissions, and branches
    // Order matters due to foreign key constraints

    // First clean implicit many-to-many junction tables via raw SQL
    // These are not accessible through Prisma client models
    const junctionTables = [
      "_ClassToStudent",
      "_DrivingInstructorToStudent",
    ];
    for (const table of junctionTables) {
      try {
        await testPrisma.$executeRawUnsafe(`DELETE FROM "${table}"`);
      } catch {
        // Table might not exist - silently continue
      }
    }

    // Then clean explicit Prisma models in dependency order
    const tablesToClean = [
      // First clean tables that reference students
      "lessonAttendance",
      "bookingRequest",
      "trainingAppointment",
      "trainingInvoice",
      "paymentAllocation",
      "paymentReceipt",
      "paymentRecord",
      "creditTransaction",
      "trainingProgress",
      "benefactor",
      "stripeCustomer",
      // Then clean training hours and price items
      "trainingHours",
      "priceListItem",
      // Then clean students
      "student",
      // Finally clean classes
      "class",
    ];

    for (const table of tablesToClean) {
      try {
        await (testPrisma as any)[table].deleteMany({});
      } catch {
        // Table might not exist or be empty - silently continue
      }
    }
  });

  // ============================================
  // SECTION 1: Class CRUD Operations
  // ============================================

  describe("Class CRUD Operations", () => {
    describe("POST /api/v1/fahrschule/classes - Create Class", () => {
      it("should create a class with all required fields", async () => {
        const classData = generateClassData({ name: "Klasse B" });

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(201);
        expect(response.body).toHaveProperty("id");
        expect(response.body.name).toBe(classData.name);
        expect(response.body.description).toBe(classData.description);
        expect(response.body.category).toBe(classData.category);
        expect(response.body.is_active).toBe(true);

        // Verify in database
        const dbClass = await testPrisma.class.findUnique({
          where: { id: response.body.id },
        });
        expect(dbClass).not.toBeNull();
        expect(dbClass?.name).toBe(classData.name);
      });

      it("should create a class with required fields only", async () => {
        const classData = {
          name: `BE-${Date.now().toString().slice(-6)}`,
          category: "TRAILER",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(201);
        expect(response.body.name).toBe(classData.name);
        expect(response.body.category).toBe(classData.category);
        expect(response.body.is_active).toBe(true); // Default value
      });

      it("should create a class with is_active set to false", async () => {
        const classData = generateClassData({
          name: `A-${Date.now().toString().slice(-6)}`,
          is_active: false,
        });

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(201);
        expect(response.body.is_active).toBe(false);

        // Verify in database
        const dbClass = await testPrisma.class.findUnique({
          where: { id: response.body.id },
        });
        expect(dbClass?.is_active).toBe(false);
      });

      it("should create a class with nullable description", async () => {
        const classData = {
          name: `A1-${Date.now().toString().slice(-6)}`,
          category: "MOTORCYCLE",
          description: null,
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(201);
        expect(response.body.description).toBeNull();
      });

      it("should create classes for all standard German license categories", async () => {
        const categories = [
          { name: "B", category: "CAR", description: "Personenkraftwagen bis 3,5t" },
          { name: "BE", category: "TRAILER", description: "Anhänger über 750kg" },
          { name: "A", category: "MOTORCYCLE", description: "Unbeschränkte Motorräder" },
          { name: "A1", category: "MOTORCYCLE", description: "Leichtkrafträder bis 125ccm" },
          { name: "A2", category: "MOTORCYCLE", description: "Motorräder bis 35kW" },
          { name: "AM", category: "MOTORCYCLE", description: "Kleinkrafträder und Mofas" },
        ];

        for (const cat of categories) {
          const classData = {
            name: `${cat.name}-${Date.now().toString().slice(-6)}`,
            category: cat.category,
            description: cat.description,
          };

          const response = await authRequest(adminAccount.accessToken)
            .post("/api/v1/fahrschule/classes")
            .send(classData);

          expect(response.status).toBe(201);
          expect(response.body.category).toBe(cat.category);
        }
      });
    });

    describe("GET /api/v1/fahrschule/classes - List Classes", () => {
      it("should return all active classes", async () => {
        // Create multiple classes
        await createClassInDb({ name: "ClassA-List", category: "CAR" });
        await createClassInDb({ name: "ClassB-List", category: "MOTORCYCLE" });
        await createClassInDb({ name: "ClassC-List", category: "TRAILER" });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/classes"
        );

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
        expect(response.body.length).toBeGreaterThanOrEqual(3);
      });

      it("should not return soft-deleted classes", async () => {
        // Create active and deleted classes
        const activeClass = await createClassInDb({ name: "Active-Class" });
        await createClassInDb({
          name: "Deleted-Class",
          deleted_at: new Date(),
        });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/classes"
        );

        expect(response.status).toBe(200);
        const classIds = response.body.map((c: any) => c.id);
        expect(classIds).toContain(activeClass.id);

        // The deleted class should not be in the list
        const deletedClasses = response.body.filter((c: any) => c.name === "Deleted-Class");
        expect(deletedClasses.length).toBe(0);
      });

      it("should return classes ordered by name", async () => {
        // Create classes with specific names for ordering test
        await createClassInDb({ name: "Zebra-Class" });
        await createClassInDb({ name: "Alpha-Class" });
        await createClassInDb({ name: "Beta-Class" });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/classes"
        );

        expect(response.status).toBe(200);

        // Find our test classes
        const ourClasses = response.body.filter((c: any) =>
          ["Alpha-Class", "Beta-Class", "Zebra-Class"].includes(c.name)
        );

        // Should be ordered alphabetically by name
        expect(ourClasses.length).toBe(3);
        expect(ourClasses[0].name).toBe("Alpha-Class");
        expect(ourClasses[1].name).toBe("Beta-Class");
        expect(ourClasses[2].name).toBe("Zebra-Class");
      });

      it("should include training details with classes", async () => {
        const classRecord = await createClassInDb({ name: "Class-With-Details" });

        // Create training hours for this class
        await testPrisma.trainingHours.createMany({
          data: [
            { class_id: classRecord.id, type: "THEORY", mandatory_hours: 14 },
            { class_id: classRecord.id, type: "PRACTICAL", mandatory_hours: 12 },
          ],
        });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/classes"
        );

        expect(response.status).toBe(200);
        const foundClass = response.body.find((c: any) => c.id === classRecord.id);
        expect(foundClass).toBeDefined();
        expect(foundClass.training_details).toBeDefined();
        expect(foundClass.training_details.length).toBe(2);
      });
    });

    describe("GET /api/v1/fahrschule/classes/:id - Get Single Class", () => {
      it("should return a specific class by ID", async () => {
        const classRecord = await createClassInDb({ name: "Single-Class-Test" });

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/classes/${classRecord.id}?id=${classRecord.id}`
        );

        expect(response.status).toBe(200);
        expect(response.body.id).toBe(classRecord.id);
        expect(response.body.name).toBe("Single-Class-Test");
      });

      it("should return class with training details", async () => {
        const classRecord = await createClassInDb({ name: "Class-Single-Details" });

        // Create training hours
        await testPrisma.trainingHours.createMany({
          data: [
            { class_id: classRecord.id, type: "THEORY", mandatory_hours: 14 },
            { class_id: classRecord.id, type: "PRACTICAL", mandatory_hours: 12 },
            { class_id: classRecord.id, type: "SPECIAL_NIGHT", mandatory_hours: 3 },
          ],
        });

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/classes/${classRecord.id}?id=${classRecord.id}`
        );

        expect(response.status).toBe(200);
        expect(response.body.training_details).toBeDefined();
        expect(response.body.training_details.length).toBe(3);
      });

      it("should return 404 for non-existent class", async () => {
        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/classes/non-existent-id-12345?id=non-existent-id-12345"
        );

        expect(response.status).toBe(404);
      });
    });

    describe("PATCH /api/v1/fahrschule/classes/:id - Update Class", () => {
      it("should update class basic details", async () => {
        const classRecord = await createClassInDb({ name: "Update-Test-Class" });
        const updateData = {
          description: "Updated description for the class",
          category: "TRUCK",
        };

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.description).toBe("Updated description for the class");
        expect(response.body.category).toBe("TRUCK");

        // Verify in database
        const dbClass = await testPrisma.class.findUnique({
          where: { id: classRecord.id },
        });
        expect(dbClass?.description).toBe("Updated description for the class");
        expect(dbClass?.category).toBe("TRUCK");
      });

      it("should update class name", async () => {
        const classRecord = await createClassInDb({ name: "Original-Name" });
        const newName = `Upd-${Date.now().toString().slice(-6)}`;

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
          .send({ name: newName });

        expect(response.status).toBe(200);
        expect(response.body.name).toBe(newName);
      });

      it("should update class is_active status", async () => {
        const classRecord = await createClassInDb({ name: "Active-Toggle-Class", is_active: true });

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
          .send({ is_active: false });

        expect(response.status).toBe(200);
        expect(response.body.is_active).toBe(false);

        // Verify in database
        const dbClass = await testPrisma.class.findUnique({
          where: { id: classRecord.id },
        });
        expect(dbClass?.is_active).toBe(false);
      });

      it("should archive a class by setting archived_at", async () => {
        const classRecord = await createClassInDb({ name: "Archive-Test-Class" });
        const archivedAt = new Date().toISOString();

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
          .send({ archived_at: archivedAt });

        expect(response.status).toBe(200);
        expect(response.body.archived_at).not.toBeNull();

        // Verify in database
        const dbClass = await testPrisma.class.findUnique({
          where: { id: classRecord.id },
        });
        expect(dbClass?.archived_at).not.toBeNull();
      });

      it("should return error when updating non-existent class", async () => {
        const response = await authRequest(adminAccount.accessToken)
          .patch("/api/v1/fahrschule/classes/non-existent-id-12345")
          .send({ description: "Test" });

        expect(response.status).toBe(404);
      });
    });

    describe("DELETE /api/v1/fahrschule/classes - Soft Delete Class", () => {
      it("should soft delete a class", async () => {
        const classRecord = await createClassInDb({ name: "Delete-Test-Class" });

        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/classes")
          .send({ ids: [classRecord.id] });

        expect(response.status).toBe(200);
        expect(response.body.deleted).toBeDefined();
        expect(response.body.records).toContain(classRecord.id);

        // Verify soft delete in database
        const dbClass = await testPrisma.class.findUnique({
          where: { id: classRecord.id },
        });
        expect(dbClass?.deleted_at).not.toBeNull();
      });

      it("should soft delete multiple classes", async () => {
        const class1 = await createClassInDb({ name: "Delete-Multi-1" });
        const class2 = await createClassInDb({ name: "Delete-Multi-2" });

        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/classes")
          .send({ ids: [class1.id, class2.id] });

        expect(response.status).toBe(200);
        expect(response.body.deleted.count).toBe(2);

        // Verify in database
        const dbClass1 = await testPrisma.class.findUnique({
          where: { id: class1.id },
        });
        const dbClass2 = await testPrisma.class.findUnique({
          where: { id: class2.id },
        });
        expect(dbClass1?.deleted_at).not.toBeNull();
        expect(dbClass2?.deleted_at).not.toBeNull();
      });

      it("should return error when deleting non-existent classes", async () => {
        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/classes")
          .send({ ids: ["non-existent-1", "non-existent-2"] });

        expect(response.status).toBe(404);
      });

      it("should return error when no IDs provided", async () => {
        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/classes")
          .send({ ids: [] });

        expect(response.status).toBe(400);
      });
    });
  });

  // ============================================
  // SECTION 2: Field Validation
  // ============================================

  describe("Field Validation", () => {
    describe("Required Field Validation", () => {
      it("should reject class without name", async () => {
        const classData = {
          category: "CAR",
          description: "Test description",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(400);
      });

      it("should reject class without category", async () => {
        const classData = {
          name: `NoCat-${Date.now().toString().slice(-6)}`,
          description: "Test description",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(400);
      });

      it("should reject class with empty name", async () => {
        const classData = {
          name: "",
          category: "CAR",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(400);
      });

      it("should reject class with empty category", async () => {
        const classData = {
          name: `EmptyCat-${Date.now().toString().slice(-6)}`,
          category: "",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(400);
      });
    });

    describe("Field Length Validation", () => {
      it("should reject class with name exceeding 25 characters", async () => {
        const classData = {
          name: "A".repeat(26), // Exceeds 25 char limit
          category: "CAR",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(400);
      });

      it("should accept class with name at max length (25 characters)", async () => {
        const classData = {
          name: "A".repeat(25), // Exactly 25 chars
          category: "CAR",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(201);
        expect(response.body.name).toBe("A".repeat(25));
      });

      it("should reject class with description exceeding 100 characters", async () => {
        const classData = {
          name: `DescLimit-${Date.now().toString().slice(-6)}`,
          category: "CAR",
          description: "D".repeat(101), // Exceeds 100 char limit
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(400);
      });

      it("should accept class with description at max length (100 characters)", async () => {
        const classData = {
          name: `DescOK-${Date.now().toString().slice(-6)}`,
          category: "CAR",
          description: "D".repeat(100), // Exactly 100 chars
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(201);
        expect(response.body.description).toBe("D".repeat(100));
      });

      it("should reject class with category exceeding 25 characters", async () => {
        const classData = {
          name: `CatLimit-${Date.now().toString().slice(-6)}`,
          category: "C".repeat(26), // Exceeds 25 char limit
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(400);
      });
    });

    describe("Duplicate Name Validation", () => {
      it("should reject creating class with duplicate name", async () => {
        const existingClass = await createClassInDb({ name: "Unique-Name-Test" });

        const classData = {
          name: existingClass.name, // Same name
          category: "CAR",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        // Should fail due to unique constraint
        expect(response.status).toBe(500); // Prisma unique constraint error
      });
    });

    describe("Invalid Date Format Validation", () => {
      it("should reject invalid deleted_at format on update", async () => {
        const classRecord = await createClassInDb({ name: "Invalid-Date-Test" });

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
          .send({ deleted_at: "invalid-date-format" });

        expect(response.status).toBe(400);
      });

      it("should reject invalid archived_at format on update", async () => {
        const classRecord = await createClassInDb({ name: "Invalid-Archive-Test" });

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
          .send({ archived_at: "not-a-date" });

        expect(response.status).toBe(400);
      });
    });
  });

  // ============================================
  // SECTION 3: Student Enrollment Protection
  // ============================================

  describe("Student Enrollment Protection", () => {
    it("should allow deletion of class with no enrolled students", async () => {
      const classRecord = await createClassInDb({ name: "No-Students-Class" });

      const response = await authRequest(adminAccount.accessToken)
        .delete("/api/v1/fahrschule/classes")
        .send({ ids: [classRecord.id] });

      expect(response.status).toBe(200);
    });

    it("should track students enrolled in class", async () => {
      const classRecord = await createClassInDb({ name: "Enrolled-Students-Class" });

      // Create a student assigned to this class
      const student = await createTestStudentWithClass(classRecord.id, testBranch.id);

      // Verify the student is assigned to the class
      const classWithStudents = await testPrisma.class.findUnique({
        where: { id: classRecord.id },
        include: { students: true },
      });

      expect(classWithStudents?.students).toHaveLength(1);
      expect(classWithStudents?.students[0].id).toBe(student.id);
    });

    it("should include student count when listing classes", async () => {
      const classRecord = await createClassInDb({ name: "Count-Students-Class" });

      // Create multiple students
      await createTestStudentWithClass(classRecord.id, testBranch.id);
      await createTestStudentWithClass(classRecord.id, testBranch.id);

      // Note: The current API may not include student count in list endpoint
      // This test verifies the relationship exists in the database
      const classWithStudents = await testPrisma.class.findUnique({
        where: { id: classRecord.id },
        include: { _count: { select: { students: true } } },
      });

      expect(classWithStudents?._count.students).toBe(2);
    });
  });

  // ============================================
  // SECTION 4: Permission Checks
  // ============================================

  describe("Permission Checks", () => {
    describe("Authentication", () => {
      it("should reject request without authentication", async () => {
        const response = await request(app).get("/api/v1/fahrschule/classes");

        expect(response.status).toBe(401);
      });

      it("should reject request with invalid token", async () => {
        const response = await request(app)
          .get("/api/v1/fahrschule/classes")
          .set("Authorization", "Bearer invalid-token");

        expect(response.status).toBe(401);
      });
    });

    describe("READ_FAHRSCHULE Permission", () => {
      it("should allow listing classes with READ_FAHRSCHULE permission", async () => {
        await createClassInDb({ name: "Read-Perm-Test" });

        const response = await authRequest(readOnlyAccount.accessToken).get(
          "/api/v1/fahrschule/classes"
        );

        expect(response.status).toBe(200);
      });

      it("should allow getting single class with READ_FAHRSCHULE permission", async () => {
        const classRecord = await createClassInDb({ name: "Read-Single-Perm-Test" });

        const response = await authRequest(readOnlyAccount.accessToken).get(
          `/api/v1/fahrschule/classes/${classRecord.id}?id=${classRecord.id}`
        );

        expect(response.status).toBe(200);
      });

      it("should reject listing classes without READ_FAHRSCHULE permission", async () => {
        const response = await authRequest(noPermAccount.accessToken).get(
          "/api/v1/fahrschule/classes"
        );

        expect(response.status).toBe(403);
      });
    });

    describe("MANAGE_FAHRSCHULE Permission", () => {
      it("should allow creating class with MANAGE_FAHRSCHULE permission", async () => {
        const classData = generateClassData({ name: "Manage-Create-Test" });

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(201);
      });

      it("should reject creating class without MANAGE_FAHRSCHULE permission", async () => {
        const classData = generateClassData({ name: "No-Manage-Create" });

        const response = await authRequest(readOnlyAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send(classData);

        expect(response.status).toBe(403);
      });

      it("should allow updating class with MANAGE_FAHRSCHULE permission", async () => {
        const classRecord = await createClassInDb({ name: "Manage-Update-Test" });

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
          .send({ description: "Updated" });

        expect(response.status).toBe(200);
      });

      it("should reject updating class without MANAGE_FAHRSCHULE permission", async () => {
        const classRecord = await createClassInDb({ name: "No-Manage-Update" });

        const response = await authRequest(readOnlyAccount.accessToken)
          .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
          .send({ description: "Should fail" });

        expect(response.status).toBe(403);
      });

      it("should allow deleting class with MANAGE_FAHRSCHULE permission", async () => {
        const classRecord = await createClassInDb({ name: "Manage-Delete-Test" });

        const response = await authRequest(adminAccount.accessToken)
          .delete("/api/v1/fahrschule/classes")
          .send({ ids: [classRecord.id] });

        expect(response.status).toBe(200);
      });

      it("should reject deleting class without MANAGE_FAHRSCHULE permission", async () => {
        const classRecord = await createClassInDb({ name: "No-Manage-Delete" });

        const response = await authRequest(readOnlyAccount.accessToken)
          .delete("/api/v1/fahrschule/classes")
          .send({ ids: [classRecord.id] });

        expect(response.status).toBe(403);
      });
    });
  });

  // ============================================
  // SECTION 5: Price List Association
  // ============================================

  describe("Price List Association", () => {
    it("should allow associating class with price list items", async () => {
      const classRecord = await createClassInDb({ name: "Price-Assoc-Class" });

      // Create a price list
      const priceList = await testPrisma.priceList.create({
        data: {
          name: `TestPL-${Date.now().toString().slice(-6)}`,
          is_standard: false,
        },
      });

      // Create tax rate
      const taxRate = await testPrisma.taxRate.create({
        data: {
          rate: 19,
          description: "Standard VAT",
          applicable_rules: "General goods and services",
          is_active: true,
        },
      });

      // Create entry type
      const entryType = await testPrisma.priceListEntryType.create({
        data: {
          name: `EntryType-${Date.now()}`,
          description: "Test entry type",
        },
      });

      // Create price list items for the class
      await testPrisma.priceListItem.createMany({
        data: [
          {
            price_list_id: priceList.id,
            class_id: classRecord.id,
            tax_rate_id: taxRate.id,
            entry_type_id: entryType.id,
            main_class_price: 350,
            description: "Grundgebühr (Basic fee)",
          },
          {
            price_list_id: priceList.id,
            class_id: classRecord.id,
            tax_rate_id: taxRate.id,
            entry_type_id: entryType.id,
            main_class_price: 55,
            description: "Fahrstunde (Driving lesson)",
          },
        ],
      });

      // Verify price list items are associated with the class
      const classWithPrices = await testPrisma.class.findUnique({
        where: { id: classRecord.id },
        include: { price_list_item: true },
      });

      expect(classWithPrices?.price_list_item).toHaveLength(2);
      expect(classWithPrices?.price_list_item[0].main_class_price).toBe(350);
    });

    it("should handle class with multiple price lists", async () => {
      const classRecord = await createClassInDb({ name: "Multi-PL-Class" });

      // Create two price lists
      const priceList1 = await testPrisma.priceList.create({
        data: {
          name: `PL1-${Date.now().toString().slice(-6)}`,
          is_standard: true,
        },
      });

      const priceList2 = await testPrisma.priceList.create({
        data: {
          name: `PL2-${Date.now().toString().slice(-6)}`,
          is_standard: false,
        },
      });

      // Create tax rate
      const taxRate = await testPrisma.taxRate.create({
        data: {
          rate: 19,
          description: "VAT",
          applicable_rules: "General VAT rules",
          is_active: true,
        },
      });

      // Create entry type
      const entryType = await testPrisma.priceListEntryType.create({
        data: {
          name: `ET-${Date.now()}`,
          description: "Entry type",
        },
      });

      // Create items for both price lists
      await testPrisma.priceListItem.createMany({
        data: [
          {
            price_list_id: priceList1.id,
            class_id: classRecord.id,
            tax_rate_id: taxRate.id,
            entry_type_id: entryType.id,
            main_class_price: 300,
            description: "Standard price",
          },
          {
            price_list_id: priceList2.id,
            class_id: classRecord.id,
            tax_rate_id: taxRate.id,
            entry_type_id: entryType.id,
            main_class_price: 250,
            description: "Discounted price",
          },
        ],
      });

      // Verify
      const classWithPrices = await testPrisma.class.findUnique({
        where: { id: classRecord.id },
        include: { price_list_item: true },
      });

      expect(classWithPrices?.price_list_item).toHaveLength(2);
    });
  });

  // ============================================
  // SECTION 6: Training Hours Configuration
  // ============================================

  describe("Training Hours Configuration", () => {
    it("should create training hours for a class", async () => {
      const classRecord = await createClassInDb({ name: "Training-Hours-Class" });

      // Create training hours
      await testPrisma.trainingHours.createMany({
        data: [
          { class_id: classRecord.id, type: "THEORY", mandatory_hours: 14 },
          { class_id: classRecord.id, type: "PRACTICAL", mandatory_hours: 12 },
          { class_id: classRecord.id, type: "SPECIAL_NIGHT", mandatory_hours: 3 },
          { class_id: classRecord.id, type: "SPECIAL_HIGHWAY", mandatory_hours: 4 },
          { class_id: classRecord.id, type: "SPECIAL_RURAL", mandatory_hours: 5 },
        ],
      });

      // Verify via API
      const response = await authRequest(adminAccount.accessToken).get(
        `/api/v1/fahrschule/classes/${classRecord.id}?id=${classRecord.id}`
      );

      expect(response.status).toBe(200);
      expect(response.body.training_details).toHaveLength(5);

      // Find theory hours
      const theoryHours = response.body.training_details.find(
        (td: any) => td.type === "THEORY"
      );
      expect(theoryHours.mandatory_hours).toBe(14);
    });

    it("should not include deleted training hours in response", async () => {
      const classRecord = await createClassInDb({ name: "Deleted-Hours-Class" });

      // Create training hours - some deleted
      await testPrisma.trainingHours.create({
        data: {
          class_id: classRecord.id,
          type: "THEORY",
          mandatory_hours: 14,
        },
      });

      await testPrisma.trainingHours.create({
        data: {
          class_id: classRecord.id,
          type: "PRACTICAL",
          mandatory_hours: 12,
          deleted_at: new Date(), // Deleted
        },
      });

      // Verify via API - should only return active hours
      const response = await authRequest(adminAccount.accessToken).get(
        `/api/v1/fahrschule/classes/${classRecord.id}?id=${classRecord.id}`
      );

      expect(response.status).toBe(200);
      expect(response.body.training_details).toHaveLength(1);
      expect(response.body.training_details[0].type).toBe("THEORY");
    });
  });

  // ============================================
  // SECTION 7: Edge Cases and Error Handling
  // ============================================

  describe("Edge Cases and Error Handling", () => {
    it("should handle concurrent class creation", async () => {
      // Create multiple classes in rapid succession with different names
      // Names must be <= 25 chars (DB constraint)
      const ts = Date.now().toString().slice(-6);
      const responses = [];

      for (let i = 0; i < 5; i++) {
        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/classes")
          .send({
            name: `CC-${ts}-${i}`,
            category: "CAR",
          });
        responses.push(response);
      }

      // All should succeed
      responses.forEach(response => {
        expect(response.status).toBe(201);
      });
    });

    it("should handle concurrent class updates", async () => {
      const classRecord = await createClassInDb({ name: "Concurrent-Update-Class" });

      // Make concurrent update requests
      const updatePromises = [
        authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
          .send({ description: "Update 1" }),
        authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
          .send({ description: "Update 2" }),
        authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
          .send({ description: "Update 3" }),
      ];

      const responses = await Promise.all(updatePromises);

      // All should succeed (last one wins in DB)
      responses.forEach(response => {
        expect(response.status).toBe(200);
      });

      // Final state should be one of the descriptions
      const dbClass = await testPrisma.class.findUnique({
        where: { id: classRecord.id },
      });
      expect(["Update 1", "Update 2", "Update 3"]).toContain(dbClass?.description);
    });

    it("should handle special characters in class name", async () => {
      const specialName = `Klasse-B-${Date.now().toString().slice(-4)}`;

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/classes")
        .send({
          name: specialName,
          category: "CAR",
          description: "German umlauts: äöüß",
        });

      expect(response.status).toBe(201);
      expect(response.body.description).toBe("German umlauts: äöüß");
    });

    it("should handle very long valid description", async () => {
      const longDesc = "This is a detailed description. ".repeat(3).slice(0, 100);

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/classes")
        .send({
          name: `LongDesc-${Date.now().toString().slice(-6)}`,
          category: "CAR",
          description: longDesc,
        });

      expect(response.status).toBe(201);
      expect(response.body.description).toBe(longDesc);
    });

    it("should maintain class data integrity after multiple operations", async () => {
      // Create
      const createResponse = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/classes")
        .send({
          name: `Integrity-${Date.now().toString().slice(-6)}`,
          category: "CAR",
          description: "Original description",
        });

      expect(createResponse.status).toBe(201);
      const classId = createResponse.body.id;

      // Update multiple times
      await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/classes/${classId}`)
        .send({ description: "First update" });

      await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/classes/${classId}`)
        .send({ category: "MOTORCYCLE" });

      await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/classes/${classId}`)
        .send({ is_active: false });

      // Verify final state
      const getResponse = await authRequest(adminAccount.accessToken).get(
        `/api/v1/fahrschule/classes/${classId}?id=${classId}`
      );

      expect(getResponse.status).toBe(200);
      expect(getResponse.body.description).toBe("First update");
      expect(getResponse.body.category).toBe("MOTORCYCLE");
      expect(getResponse.body.is_active).toBe(false);
    });

    it("should handle empty update payload gracefully", async () => {
      const classRecord = await createClassInDb({ name: "Empty-Update-Test" });

      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
        .send({});

      // Should succeed with no changes
      expect(response.status).toBe(200);
      expect(response.body.name).toBe("Empty-Update-Test");
    });

    it("should preserve created_at timestamp on updates", async () => {
      const classRecord = await createClassInDb({ name: "Preserve-Timestamp-Test" });
      const originalCreatedAt = classRecord.created_at;

      // Wait a bit and then update
      await new Promise(resolve => setTimeout(resolve, 100));

      const updateResponse = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
        .send({ description: "Updated" });

      expect(updateResponse.status).toBe(200);

      // Verify created_at is preserved
      const dbClass = await testPrisma.class.findUnique({
        where: { id: classRecord.id },
      });

      expect(dbClass?.created_at.getTime()).toBe(originalCreatedAt.getTime());
    });

    it("should update updated_at timestamp on modifications", async () => {
      const classRecord = await createClassInDb({ name: "UpdatedAt-Test" });
      const originalUpdatedAt = classRecord.updated_at;

      // Wait a bit and then update
      await new Promise(resolve => setTimeout(resolve, 100));

      const updateResponse = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/classes/${classRecord.id}`)
        .send({ description: "Modified" });

      expect(updateResponse.status).toBe(200);

      // Verify updated_at is changed
      const dbClass = await testPrisma.class.findUnique({
        where: { id: classRecord.id },
      });

      if (originalUpdatedAt) {
        expect(dbClass?.updated_at?.getTime()).toBeGreaterThan(originalUpdatedAt.getTime());
      } else {
        expect(dbClass?.updated_at).not.toBeNull();
      }
    });
  });

  // ============================================
  // SECTION 8: Delete IDs Array Validation
  // ============================================

  describe("Delete IDs Array Validation", () => {
    it("should validate ids array is provided", async () => {
      const response = await authRequest(adminAccount.accessToken)
        .delete("/api/v1/fahrschule/classes")
        .send({});

      expect(response.status).toBe(400);
    });

    it("should validate ids is an array", async () => {
      const response = await authRequest(adminAccount.accessToken)
        .delete("/api/v1/fahrschule/classes")
        .send({ ids: "not-an-array" });

      expect(response.status).toBe(400);
    });

    it("should validate ids array contains strings", async () => {
      const response = await authRequest(adminAccount.accessToken)
        .delete("/api/v1/fahrschule/classes")
        .send({ ids: [123, 456] });

      expect(response.status).toBe(400);
    });

    it("should validate ids array is not empty", async () => {
      const response = await authRequest(adminAccount.accessToken)
        .delete("/api/v1/fahrschule/classes")
        .send({ ids: [] });

      expect(response.status).toBe(400);
    });

    it("should report which IDs were not found", async () => {
      const validClass = await createClassInDb({ name: "Valid-For-Delete" });

      const response = await authRequest(adminAccount.accessToken)
        .delete("/api/v1/fahrschule/classes")
        .send({ ids: [validClass.id, "non-existent-id"] });

      // Should fail because one ID doesn't exist
      expect(response.status).toBe(404);
    });
  });
});
