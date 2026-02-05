/**
 * E2E Test: Audit Logs (Real Database)
 *
 * Comprehensive tests for the audit log functionality:
 * - Get audit logs for specific entities
 * - Get audit logs for specific accounts
 * - Get lesson history (lesson + attendance changes)
 * - Permission checks (READ_AUDIT_LOGS required)
 * - Audit log creation on CRUD operations
 * - Pagination and limit parameters
 * - Error handling
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import request from "supertest";
import bcrypt from "bcryptjs";
import { createServer } from "../../src/utils/server.js";
import {
  testPrisma,
  setupTestDatabase,
  teardownTestDatabase,
  cleanDatabase,
  testDataGenerators,
  isDatabaseAvailable,
  authenticatedRequest,
} from "./setup.js";
import type { Express } from "express";
import type { Role, Permission, Account, Student } from "@prisma/client";

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Audit Logs (Real Database)", () => {
  let app: Express;
  const testPassword = "Test@Password123!";
  let hashedPassword: string;

  // Test data holders
  let adminRole: Role;
  let nonAuditRole: Role;
  let readAuditLogsPermission: Permission;
  let readStudentsPermission: Permission;

  // Admin user with READ_AUDIT_LOGS permission
  let adminAccount: Account;
  let adminAccessToken: string;

  // User without READ_AUDIT_LOGS permission
  let nonAuditAccount: Account;
  let nonAuditAccessToken: string;

  // Test student
  let testStudent: Student;

  /**
   * Helper to generate a short ID for Student (VarChar(10))
   */
  const generateShortId = () => {
    return Math.random().toString(36).substring(2, 12).toUpperCase();
  };

  /**
   * Helper to create a user with account and optional role
   */
  const createUserWithAccount = async (
    overrides: Partial<{
      email: string;
      email_verified: boolean;
      is_active: boolean;
    }> = {}
  ) => {
    const email = overrides.email || testDataGenerators.email();

    // Create user first
    const user = await testPrisma.user.create({
      data: {
        first_name: "Test",
        last_name: "User",
        email,
      },
    });

    // Create account with entity_id pointing to user
    const account = await testPrisma.account.create({
      data: {
        email,
        password: hashedPassword,
        entity_type: "USER",
        entity_id: user.id,
        email_verified: overrides.email_verified ?? true,
        is_active: overrides.is_active ?? true,
        failed_login_attempts: 0,
      },
    });

    return { user, account, email };
  };

  /**
   * Helper to assign role to account
   */
  const assignRoleToAccount = async (accountId: string, roleId: string) => {
    return testPrisma.accountRole.create({
      data: {
        account_id: accountId,
        role_id: roleId,
      },
    });
  };

  /**
   * Helper to login and get access token
   */
  const loginAndGetToken = async (email: string): Promise<string> => {
    // Use mobile client header to get tokens in response body
    const response = await request(app)
      .post("/api/v1/accounts/login")
      .set("X-Client-Type", "mobile")
      .send({
        email,
        password: testPassword,
      });

    if (response.status !== 200) {
      throw new Error(`Login failed: ${response.status} - ${JSON.stringify(response.body)}`);
    }

    // For mobile clients, tokens should be in response body
    let accessToken: string | undefined;

    // Try mobile response format first (tokens in body)
    if (response.body.data?.tokens?.accessToken) {
      accessToken = response.body.data.tokens.accessToken;
    }

    // Fallback to cookies
    if (!accessToken) {
      const cookies = response.headers["set-cookie"];
      if (cookies) {
        const accessTokenCookie = (Array.isArray(cookies) ? cookies : [cookies]).find((c: string) =>
          c.startsWith("accessToken=")
        );
        if (accessTokenCookie) {
          accessToken = accessTokenCookie.split("=")[1].split(";")[0];
        }
      }
    }

    // Another fallback - check other body locations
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
   * Helper to create audit log directly in the database for testing
   */
  const createTestAuditLog = async (data: {
    account_id: string;
    action: string;
    entity?: string;
    entity_id?: string;
    old_values?: Record<string, unknown>;
    new_values?: Record<string, unknown>;
    ip_address?: string;
    user_agent?: string;
  }) => {
    return testPrisma.auditLog.create({
      data: {
        account_id: data.account_id,
        action: data.action,
        entity: data.entity,
        entity_id: data.entity_id,
        old_values: data.old_values ? JSON.parse(JSON.stringify(data.old_values)) : null,
        new_values: data.new_values ? JSON.parse(JSON.stringify(data.new_values)) : null,
        ip_address: data.ip_address,
        user_agent: data.user_agent,
      },
    });
  };

  /**
   * Helper to create test student directly in database
   */
  const createTestStudent = async (overrides: Partial<{ first_name: string; last_name: string; email: string }> = {}) => {
    const studentId = generateShortId();
    const email = overrides.email || testDataGenerators.email();

    return testPrisma.student.create({
      data: {
        id: studentId,
        first_name: overrides.first_name || "Test",
        last_name: overrides.last_name || "Student",
        email,
        gender: "Male",
        birthday: "1990-01-01",
        telephone: "+49123456789",
        address: "Test Street 1",
        city: "Berlin",
        postcode: "10115",
      },
    });
  };

  beforeAll(async () => {
    // Create real app
    app = createServer();

    // Setup test database
    await setupTestDatabase();

    // Hash password for test accounts
    hashedPassword = await bcrypt.hash(testPassword, 10);

    // Create permissions
    readAuditLogsPermission = await testPrisma.permission.upsert({
      where: { name: "READ_AUDIT_LOGS" },
      update: {},
      create: { name: "READ_AUDIT_LOGS", description: "Can read audit logs" },
    });

    readStudentsPermission = await testPrisma.permission.upsert({
      where: { name: "READ_STUDENTS" },
      update: {},
      create: { name: "READ_STUDENTS", description: "Can read students" },
    });

    // Create admin role with READ_AUDIT_LOGS permission (use unique name to avoid conflicts)
    const adminRoleName = `AUDIT_ADMIN_${Date.now()}`;
    adminRole = await testPrisma.role.create({
      data: { name: adminRoleName, description: "Admin with audit log access" },
    });

    // Link permission to admin role
    await testPrisma.rolePermission.create({
      data: {
        role_id: adminRole.id,
        permission_id: readAuditLogsPermission.id,
      },
    });

    // Create role without READ_AUDIT_LOGS permission (use unique name to avoid conflicts)
    const nonAuditRoleName = `NON_AUDIT_USER_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    nonAuditRole = await testPrisma.role.create({
      data: { name: nonAuditRoleName, description: "User without audit log access" },
    });

    // Link only READ_STUDENTS permission to non-audit role
    await testPrisma.rolePermission.create({
      data: {
        role_id: nonAuditRole.id,
        permission_id: readStudentsPermission.id,
      },
    });

    // Create BOTH users and assign their roles BEFORE any login attempts
    // (to avoid any side effects from API calls during login)

    // Create admin user
    const adminData = await createUserWithAccount();
    adminAccount = adminData.account;
    await assignRoleToAccount(adminAccount.id, adminRole.id);

    // Create non-audit user
    const nonAuditData = await createUserWithAccount();
    nonAuditAccount = nonAuditData.account;
    await assignRoleToAccount(nonAuditAccount.id, nonAuditRole.id);

    // NOW login both users (after all database setup is complete)
    adminAccessToken = await loginAndGetToken(adminData.email);
    nonAuditAccessToken = await loginAndGetToken(nonAuditData.email);

    // Create a test student for entity-based tests
    testStudent = await createTestStudent({ first_name: "Audit", last_name: "TestStudent" });
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    // Clean only audit logs before each test, keep base data
    await testPrisma.auditLog.deleteMany({});
  });

  // ============================================================================
  // SECTION 1: Entity Audit Logs
  // ============================================================================

  describe("GET /api/v1/audit/entity/:entity/:entity_id - Entity Audit Logs", () => {
    it("should retrieve audit logs for a specific entity", async () => {
      // Create audit logs for the test student
      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "CREATE",
        entity: "Student",
        entity_id: testStudent.id,
        new_values: { first_name: "Audit", last_name: "TestStudent" },
      });

      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "UPDATE",
        entity: "Student",
        entity_id: testStudent.id,
        old_values: { city: "Berlin" },
        new_values: { city: "Hamburg" },
      });

      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe("Audit logs retrieved successfully");
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBe(2);

      // Verify log structure
      const log = response.body.data[0];
      expect(log).toHaveProperty("id");
      expect(log).toHaveProperty("action");
      expect(log).toHaveProperty("entity");
      expect(log).toHaveProperty("entity_id");
      expect(log).toHaveProperty("account_id");
      expect(log).toHaveProperty("created_at");
      expect(log.entity).toBe("Student");
      expect(log.entity_id).toBe(testStudent.id);
    });

    it("should return empty array when no audit logs exist for entity", async () => {
      const newStudent = await createTestStudent({ first_name: "NoLogs" });

      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${newStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual([]);
    });

    it("should respect the limit parameter", async () => {
      // Create multiple audit logs
      for (let i = 0; i < 5; i++) {
        await createTestAuditLog({
          account_id: adminAccount.id,
          action: `ACTION_${i}`,
          entity: "Student",
          entity_id: testStudent.id,
        });
      }

      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}?limit=3`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.length).toBe(3);
    });

    it("should return audit logs in descending order by created_at", async () => {
      // Create audit logs with slight time differences
      const log1 = await createTestAuditLog({
        account_id: adminAccount.id,
        action: "FIRST_ACTION",
        entity: "Student",
        entity_id: testStudent.id,
      });

      // Small delay to ensure different timestamps
      await new Promise(resolve => setTimeout(resolve, 10));

      const log2 = await createTestAuditLog({
        account_id: adminAccount.id,
        action: "SECOND_ACTION",
        entity: "Student",
        entity_id: testStudent.id,
      });

      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.length).toBe(2);
      // Most recent should be first
      expect(response.body.data[0].action).toBe("SECOND_ACTION");
      expect(response.body.data[1].action).toBe("FIRST_ACTION");
    });

    it("should include account information in audit logs", async () => {
      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "CREATE",
        entity: "Student",
        entity_id: testStudent.id,
      });

      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      const log = response.body.data[0];
      expect(log.account).toBeDefined();
      expect(log.account.id).toBe(adminAccount.id);
      expect(log.account.email).toBeDefined();
    });

    it("should handle various entity types", async () => {
      // Create audit logs for different entity types
      const entities = ["Student", "Invoice", "Lesson", "Vehicle"];

      for (const entity of entities) {
        await createTestAuditLog({
          account_id: adminAccount.id,
          action: "CREATE",
          entity,
          entity_id: `test-${entity.toLowerCase()}-id`,
        });
      }

      // Query each entity type
      for (const entity of entities) {
        const response = await request(app)
          .get(`/api/v1/audit/entity/${entity}/test-${entity.toLowerCase()}-id`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.length).toBe(1);
        expect(response.body.data[0].entity).toBe(entity);
      }
    });

    it("should return 400 for invalid limit parameter", async () => {
      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}?limit=0`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(400);
    });

    it("should return 400 for limit exceeding 1000", async () => {
      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}?limit=1001`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(400);
    });

    it("should return 400 for invalid entity name format", async () => {
      const response = await request(app)
        .get(`/api/v1/audit/entity/123Invalid/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(400);
    });
  });

  // ============================================================================
  // SECTION 2: Account Audit Logs
  // ============================================================================

  describe("GET /api/v1/audit/account/:account_id - Account Audit Logs", () => {
    it("should retrieve audit logs for a specific account", async () => {
      // Create audit logs by the admin account
      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "LOGIN",
        ip_address: "192.168.1.1",
        user_agent: "Test Browser",
      });

      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "CREATE",
        entity: "Student",
        entity_id: testStudent.id,
      });

      const response = await request(app)
        .get(`/api/v1/audit/account/${adminAccount.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe("Account audit logs retrieved successfully");
      expect(response.body.data).toHaveProperty("account_id", adminAccount.id);
      expect(response.body.data).toHaveProperty("total");
      expect(response.body.data).toHaveProperty("logs");
      expect(Array.isArray(response.body.data.logs)).toBe(true);
      expect(response.body.data.total).toBe(2);
    });

    it("should return empty logs array when account has no audit logs", async () => {
      // Create a new account with no audit logs
      const newUserData = await createUserWithAccount();
      await assignRoleToAccount(newUserData.account.id, adminRole.id);

      const response = await request(app)
        .get(`/api/v1/audit/account/${newUserData.account.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.total).toBe(0);
      expect(response.body.data.logs).toEqual([]);
    });

    it("should respect the limit parameter", async () => {
      // Create multiple audit logs
      for (let i = 0; i < 10; i++) {
        await createTestAuditLog({
          account_id: adminAccount.id,
          action: `ACTION_${i}`,
        });
      }

      const response = await request(app)
        .get(`/api/v1/audit/account/${adminAccount.id}?limit=5`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.total).toBe(5);
      expect(response.body.data.logs.length).toBe(5);
    });

    it("should include account information in audit logs", async () => {
      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "TEST_ACTION",
      });

      const response = await request(app)
        .get(`/api/v1/audit/account/${adminAccount.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      const log = response.body.data.logs[0];
      expect(log.account).toBeDefined();
      expect(log.account.id).toBe(adminAccount.id);
    });

    it("should return audit logs with old_values and new_values", async () => {
      const oldValues = { status: "DRAFT" };
      const newValues = { status: "SENT" };

      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "UPDATE",
        entity: "Invoice",
        entity_id: "test-invoice-id",
        old_values: oldValues,
        new_values: newValues,
      });

      const response = await request(app)
        .get(`/api/v1/audit/account/${adminAccount.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      const log = response.body.data.logs[0];
      expect(log.old_values).toEqual(oldValues);
      expect(log.new_values).toEqual(newValues);
    });

    it("should return 400 for invalid limit parameter", async () => {
      const response = await request(app)
        .get(`/api/v1/audit/account/${adminAccount.id}?limit=-1`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(400);
    });
  });

  // ============================================================================
  // SECTION 3: Lesson History
  // ============================================================================

  describe("GET /api/v1/audit/lesson/:lesson_id/history - Lesson History", () => {
    let testLesson: { id: string };
    let testLessonAttendance: { id: string };
    let testInstructor: { id: string };
    let testBranch: { id: string };
    let testTrainingCourse: { id: string };

    beforeEach(async () => {
      // Create branch for training course
      testBranch = await testPrisma.branch.create({
        data: {
          name: `Test Branch ${Date.now()}`,
          address: "Test Street 1",
          city: "Berlin",
          postcode: "10115",
          country: "Germany",
          phone: "+49301234567",
          email: testDataGenerators.email(),
          is_active: true,
        },
      });

      // Create training course for lessons
      testTrainingCourse = await testPrisma.trainingCourse.create({
        data: {
          name: `Test Course ${Date.now()}`,
          start_date: new Date(),
          end_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          max_participants: 10,
          branch_id: testBranch.id,
        },
      });

      // Create instructor for lessons
      testInstructor = await testPrisma.drivingInstructor.create({
        data: {
          id: generateShortId(),
          first_name: "Test",
          last_name: "Instructor",
          email: testDataGenerators.email(),
          gender: "Male",
          birthday: "1980-01-01",
          telephone: "+49987654321",
        },
      });

      // Create a test lesson with required fields
      testLesson = await testPrisma.lesson.create({
        data: {
          instructor_id: testInstructor.id,
          training_course_id: testTrainingCourse.id,
          start: new Date(),
          end: new Date(Date.now() + 3600000),
          status: "SCHEDULED",
        },
      });

      // Create lesson attendance
      testLessonAttendance = await testPrisma.lessonAttendance.create({
        data: {
          lesson_id: testLesson.id,
          student_id: testStudent.id,
          status: "PENDING",
        },
      });
    });

    it("should retrieve lesson history including lesson and attendance changes", async () => {
      // Create audit logs for lesson
      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "CREATE",
        entity: "Lesson",
        entity_id: testLesson.id,
        new_values: { status: "SCHEDULED" },
      });

      // Create audit logs for attendance
      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "CREATE",
        entity: "LessonAttendance",
        entity_id: testLessonAttendance.id,
        new_values: { student_id: testStudent.id, status: "PENDING" },
      });

      const response = await request(app)
        .get(`/api/v1/audit/lesson/${testLesson.id}/history`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe("Lesson history retrieved successfully");
      expect(response.body.data).toHaveProperty("lesson_id", testLesson.id);
      expect(response.body.data).toHaveProperty("total");
      expect(response.body.data).toHaveProperty("logs");
      expect(Array.isArray(response.body.data.logs)).toBe(true);
      expect(response.body.data.total).toBe(2);
    });

    it("should include student name for attendance logs", async () => {
      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "UPDATE",
        entity: "LessonAttendance",
        entity_id: testLessonAttendance.id,
        old_values: { status: "PENDING" },
        new_values: { status: "ATTENDED" },
      });

      const response = await request(app)
        .get(`/api/v1/audit/lesson/${testLesson.id}/history`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      const attendanceLog = response.body.data.logs.find(
        (log: any) => log.entity === "LessonAttendance"
      );
      expect(attendanceLog).toBeDefined();
      // The student_name should be enriched in the response
      expect(attendanceLog.student_name).toBeDefined();
    });

    it("should return empty logs for lesson with no history", async () => {
      // Create a new lesson with no audit logs
      const newLesson = await testPrisma.lesson.create({
        data: {
          instructor_id: testInstructor.id,
          training_course_id: testTrainingCourse.id,
          start: new Date(),
          end: new Date(Date.now() + 3600000),
          status: "SCHEDULED",
        },
      });

      const response = await request(app)
        .get(`/api/v1/audit/lesson/${newLesson.id}/history`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.total).toBe(0);
      expect(response.body.data.logs).toEqual([]);
    });

    it("should respect the limit parameter", async () => {
      // Create multiple audit logs for the lesson
      for (let i = 0; i < 10; i++) {
        await createTestAuditLog({
          account_id: adminAccount.id,
          action: `UPDATE_${i}`,
          entity: "Lesson",
          entity_id: testLesson.id,
        });
      }

      const response = await request(app)
        .get(`/api/v1/audit/lesson/${testLesson.id}/history?limit=5`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.logs.length).toBe(5);
    });

    it("should return 400 for invalid limit parameter", async () => {
      const response = await request(app)
        .get(`/api/v1/audit/lesson/${testLesson.id}/history?limit=invalid`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(400);
    });
  });

  // ============================================================================
  // SECTION 4: Permission Checks
  // ============================================================================

  describe("Permission Checks - READ_AUDIT_LOGS Required", () => {
    it("should deny access to entity audit logs without READ_AUDIT_LOGS permission", async () => {
      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${nonAuditAccessToken}`);

      expect(response.status).toBe(403);
    });

    it("should deny access to account audit logs without READ_AUDIT_LOGS permission", async () => {
      const response = await request(app)
        .get(`/api/v1/audit/account/${adminAccount.id}`)
        .set("Authorization", `Bearer ${nonAuditAccessToken}`);

      expect(response.status).toBe(403);
    });

    it("should deny access to lesson history without READ_AUDIT_LOGS permission", async () => {
      const response = await request(app)
        .get("/api/v1/audit/lesson/test-lesson-id/history")
        .set("Authorization", `Bearer ${nonAuditAccessToken}`);

      expect(response.status).toBe(403);
    });

    it("should return 401 for unauthenticated requests", async () => {
      const response = await request(app).get(`/api/v1/audit/entity/Student/${testStudent.id}`);

      expect(response.status).toBe(401);
    });

    it("should return 401 for invalid token", async () => {
      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", "Bearer invalid-token");

      expect(response.status).toBe(401);
    });
  });

  // ============================================================================
  // SECTION 5: Audit Log Data Integrity
  // ============================================================================

  describe("Audit Log Data Integrity", () => {
    it("should preserve old_values and new_values as JSON", async () => {
      const complexOldValues = {
        settings: { theme: "light", notifications: true },
        tags: ["important", "urgent"],
      };
      const complexNewValues = {
        settings: { theme: "dark", notifications: false },
        tags: ["important", "urgent", "new"],
      };

      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "UPDATE",
        entity: "Student",
        entity_id: testStudent.id,
        old_values: complexOldValues,
        new_values: complexNewValues,
      });

      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      const log = response.body.data[0];
      expect(log.old_values).toEqual(complexOldValues);
      expect(log.new_values).toEqual(complexNewValues);
    });

    it("should store IP address and user agent", async () => {
      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "CREATE",
        entity: "Student",
        entity_id: testStudent.id,
        ip_address: "192.168.1.100",
        user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      });

      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      const log = response.body.data[0];
      expect(log.ip_address).toBe("192.168.1.100");
      expect(log.user_agent).toBe("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36");
    });

    it("should handle null values for optional fields", async () => {
      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "DELETE",
        entity: "Student",
        entity_id: testStudent.id,
        // No old_values, new_values, ip_address, or user_agent
      });

      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      const log = response.body.data[0];
      expect(log.old_values).toBeNull();
      expect(log.new_values).toBeNull();
    });
  });

  // ============================================================================
  // SECTION 6: Different Action Types
  // ============================================================================

  describe("Different Action Types", () => {
    it("should correctly log CREATE actions", async () => {
      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "CREATE",
        entity: "Student",
        entity_id: testStudent.id,
        new_values: { first_name: "New", last_name: "Student" },
      });

      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      const log = response.body.data[0];
      expect(log.action).toBe("CREATE");
      expect(log.old_values).toBeNull();
      expect(log.new_values).toEqual({ first_name: "New", last_name: "Student" });
    });

    it("should correctly log UPDATE actions with before/after values", async () => {
      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "UPDATE",
        entity: "Student",
        entity_id: testStudent.id,
        old_values: { email: "old@example.com" },
        new_values: { email: "new@example.com" },
      });

      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      const log = response.body.data[0];
      expect(log.action).toBe("UPDATE");
      expect(log.old_values).toEqual({ email: "old@example.com" });
      expect(log.new_values).toEqual({ email: "new@example.com" });
    });

    it("should correctly log DELETE actions", async () => {
      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "DELETE",
        entity: "Student",
        entity_id: testStudent.id,
        old_values: { id: testStudent.id, first_name: "Deleted" },
      });

      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      const log = response.body.data[0];
      expect(log.action).toBe("DELETE");
      expect(log.old_values).toEqual({ id: testStudent.id, first_name: "Deleted" });
    });

    it("should handle custom action types", async () => {
      const customActions = [
        "LOGIN",
        "LOGOUT",
        "PASSWORD_RESET",
        "ROLE_ASSIGNED",
        "ROLE_REMOVED",
        "EMAIL_VERIFIED",
      ];

      for (const action of customActions) {
        await createTestAuditLog({
          account_id: adminAccount.id,
          action,
        });
      }

      const response = await request(app)
        .get(`/api/v1/audit/account/${adminAccount.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      const actions = response.body.data.logs.map((log: any) => log.action);
      customActions.forEach(action => {
        expect(actions).toContain(action);
      });
    });
  });

  // ============================================================================
  // SECTION 7: Edge Cases and Error Handling
  // ============================================================================

  describe("Edge Cases and Error Handling", () => {
    it("should handle very long entity IDs", async () => {
      const longEntityId = "a".repeat(100);

      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "CREATE",
        entity: "Custom",
        entity_id: longEntityId,
      });

      const response = await request(app)
        .get(`/api/v1/audit/entity/Custom/${longEntityId}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data[0].entity_id).toBe(longEntityId);
    });

    it("should handle special characters in entity IDs", async () => {
      // Using URL-safe special characters
      const specialId = "test-id_123";

      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "CREATE",
        entity: "Special",
        entity_id: specialId,
      });

      const response = await request(app)
        .get(`/api/v1/audit/entity/Special/${specialId}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.length).toBe(1);
    });

    it("should handle large JSON values", async () => {
      const largeObject = {
        data: Array(100)
          .fill(null)
          .map((_, i) => ({
            index: i,
            value: `Item ${i}`,
            nested: { a: 1, b: 2, c: 3 },
          })),
      };

      await createTestAuditLog({
        account_id: adminAccount.id,
        action: "UPDATE",
        entity: "Student",
        entity_id: testStudent.id,
        new_values: largeObject,
      });

      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data[0].new_values).toEqual(largeObject);
    });

    it("should return correct total count with default limit", async () => {
      // Create 150 audit logs (more than default limit of 100)
      const promises = [];
      for (let i = 0; i < 150; i++) {
        promises.push(
          createTestAuditLog({
            account_id: adminAccount.id,
            action: `ACTION_${i}`,
            entity: "Student",
            entity_id: testStudent.id,
          })
        );
      }
      await Promise.all(promises);

      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      // Should return default limit (100)
      expect(response.body.data.length).toBe(100);
    });

    it("should handle concurrent audit log requests", async () => {
      // Create some audit logs first
      for (let i = 0; i < 5; i++) {
        await createTestAuditLog({
          account_id: adminAccount.id,
          action: `CONCURRENT_${i}`,
          entity: "Student",
          entity_id: testStudent.id,
        });
      }

      // Make concurrent requests
      const requests = Array(5)
        .fill(null)
        .map(() =>
          request(app)
            .get(`/api/v1/audit/entity/Student/${testStudent.id}`)
            .set("Authorization", `Bearer ${adminAccessToken}`)
        );

      const responses = await Promise.all(requests);

      // All requests should succeed
      responses.forEach(response => {
        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.length).toBe(5);
      });
    });
  });

  // ============================================================================
  // SECTION 8: HTTP Method Validation
  // ============================================================================

  describe("HTTP Method Validation", () => {
    it("should reject POST requests to entity audit logs", async () => {
      const response = await request(app)
        .post(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({ action: "CREATE" });

      expect(response.status).toBe(404);
    });

    it("should reject PUT requests to account audit logs", async () => {
      const response = await request(app)
        .put(`/api/v1/audit/account/${adminAccount.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({ action: "UPDATE" });

      expect(response.status).toBe(404);
    });

    it("should reject DELETE requests to lesson history", async () => {
      const response = await request(app)
        .delete("/api/v1/audit/lesson/test-id/history")
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(404);
    });

    it("should reject PATCH requests to audit endpoints", async () => {
      const response = await request(app)
        .patch(`/api/v1/audit/entity/Student/${testStudent.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({ action: "PATCH" });

      expect(response.status).toBe(404);
    });
  });

  // ============================================================================
  // SECTION 9: Query Parameter Validation
  // ============================================================================

  describe("Query Parameter Validation", () => {
    it("should accept valid limit values", async () => {
      const validLimits = [1, 50, 100, 500, 1000];

      for (const limit of validLimits) {
        const response = await request(app)
          .get(`/api/v1/audit/entity/Student/${testStudent.id}?limit=${limit}`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
      }
    });

    it("should reject non-numeric limit values", async () => {
      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}?limit=abc`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(400);
    });

    it("should reject negative limit values", async () => {
      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}?limit=-10`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(400);
    });

    it("should handle decimal limit values (parseInt truncates)", async () => {
      // Note: The validator uses parseInt, so "10.5" becomes 10 which is valid
      const response = await request(app)
        .get(`/api/v1/audit/entity/Student/${testStudent.id}?limit=10.5`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      // parseInt("10.5") = 10, which is a valid limit
      expect(response.status).toBe(200);
    });
  });
});
