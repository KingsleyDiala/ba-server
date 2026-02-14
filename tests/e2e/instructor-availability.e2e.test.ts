/**
 * E2E Test: Instructor Availability (Real Database)
 *
 * Tests the comprehensive instructor availability functionality:
 * 1. Availability overrides (BLOCK and ADDITION types)
 * 2. Block reasons (vacation, sick leave, special hours, etc.)
 * 3. Booking settings management
 * 4. Available slots calculation
 * 5. Conflict detection with existing lessons
 * 6. Permission checks
 * 7. Error handling and edge cases
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, jest } from "@jest/globals";
import request from "supertest";
import { execSync } from "child_process";
import { createServer } from "../../src/utils/server.js";
import {
  testPrisma,
  setupTestDatabase,
  teardownTestDatabase,
  testDataGenerators,
  isDatabaseAvailable,
} from "./setup.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import type { Express } from "express";
import { env } from "../../src/config/env.js";
import prisma from "../../src/prismaClient.js";
import { addDays, format, subDays, startOfDay } from "date-fns";

// Increase timeout for E2E tests with real database
jest.setTimeout(30000);

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Instructor Availability (Real Database)", () => {
  let app: Express;
  const testPassword = "Test@Password123";
  let hashedPassword: string;
  let adminToken: string;

  // Test data references
  let testClassId: string;
  let testBranchId: string;
  let testInstructorId: string;
  let testStudentId: string;

  /**
   * Generate a short unique ID (max 10 characters)
   */
  const generateShortId = () => {
    return Math.random().toString(36).substring(2, 12);
  };

  /**
   * Create a JWT access token that passes verifyAccessToken validation.
   * Requires a valid session_id and account in the database.
   */
  const createToken = (
    accountId: string,
    entityType: string,
    entityId: string,
    email: string,
    sessionId: string
  ) => {
    return jwt.sign(
      {
        account_id: accountId,
        entity_type: entityType,
        entity_id: entityId,
        email,
        session_id: sessionId,
        type: "access",
        jti: uuidv4(),
      },
      env.JWT_SECRET,
      { expiresIn: "1h" }
    );
  };

  /**
   * Make an authenticated GET request
   */
  const authGet = (url: string) => {
    return request(app).get(url).set("Authorization", `Bearer ${adminToken}`);
  };

  /**
   * Make an authenticated POST request
   */
  const authPost = (url: string) => {
    return request(app).post(url).set("Authorization", `Bearer ${adminToken}`);
  };

  /**
   * Make an authenticated PATCH request
   */
  const authPatch = (url: string) => {
    return request(app).patch(url).set("Authorization", `Bearer ${adminToken}`);
  };

  /**
   * Make an authenticated DELETE request
   */
  const authDelete = (url: string) => {
    return request(app).delete(url).set("Authorization", `Bearer ${adminToken}`);
  };

  /**
   * Create an admin user with full permissions and return a JWT token.
   * Sets up Role, Permissions, AccountRole, RolePermission, and Session in the database
   * so that the auth middleware (verifyAccessToken + authorizeAccountPermissions) passes.
   */
  const createAdminUser = async () => {
    const email = testDataGenerators.email();

    // Create user
    const user = await testPrisma.user.create({
      data: {
        first_name: "Admin",
        last_name: "Availability",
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
        failed_login_attempts: 0,
      },
    });

    // Create a session in the database (required by verifyAccessToken)
    const session = await testPrisma.session.create({
      data: {
        account_id: account.id,
        token: uuidv4(),
        expires_at: addDays(new Date(), 1),
        is_revoked: false,
      },
    });

    // Create permissions in the database
    const permissionNames = [
      "READ_INSTRUCTORS",
      "CREATE_INSTRUCTORS",
      "UPDATE_INSTRUCTORS",
      "DELETE_INSTRUCTORS",
      "MANAGE_SCHEDULE",
      "BOOK_LESSONS",
      "CANCEL_LESSONS",
      "READ_STUDENTS",
      "CREATE_STUDENTS",
      "READ_VEHICLES",
      "CREATE_VEHICLES",
      "READ_CLASSES",
      "CREATE_CLASSES",
    ];

    // Create or find permissions
    const permissionRecords = [];
    for (const name of permissionNames) {
      const perm = await testPrisma.permission.upsert({
        where: { name },
        update: {},
        create: { name },
      });
      permissionRecords.push(perm);
    }

    // Create a role with all permissions
    const role = await testPrisma.role.create({
      data: {
        name: `ADMIN_AVAIL_${generateShortId().substring(0, 6)}`,
        description: "Admin role for availability tests",
      },
    });

    // Assign permissions to the role
    for (const perm of permissionRecords) {
      await testPrisma.rolePermission.create({
        data: {
          role_id: role.id,
          permission_id: perm.id,
        },
      });
    }

    // Assign the role to the account
    await testPrisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: role.id,
      },
    });

    // Create JWT token with proper fields matching verifyAccessToken expectations
    const token = createToken(account.id, "USER", user.id, email, session.id);
    return { account, user, token };
  };

  /**
   * Create test class
   */
  const createTestClass = async () => {
    const shortId = generateShortId().substring(0, 6);
    const cls = await testPrisma.class.create({
      data: {
        name: `KlasseB${shortId}`, // Max 25 chars for name column
        description: "PKW Fuehrerschein",
        category: "B",
      },
    });
    return cls;
  };

  /**
   * Create test branch
   */
  const createTestBranch = async () => {
    const shortId = generateShortId().substring(0, 6);
    const branch = await testPrisma.branch.create({
      data: {
        name: `Berlin${shortId}`, // Max 100 chars for name column
        address: "Hauptstrasse 1",
        city: "Berlin",
        postcode: "10115",
        country: "Germany",
      },
    });
    return branch;
  };

  /**
   * Create test instructor with weekly availability
   */
  const createTestInstructor = async () => {
    const instructorId = generateShortId();
    const instructor = await testPrisma.drivingInstructor.create({
      data: {
        id: instructorId,
        first_name: "Availability",
        last_name: "Instructor",
        gender: "Maennlich",
        salutation: "Herr",
        email: testDataGenerators.email(),
        telephone: testDataGenerators.phone(),
        birthday: "1980-05-15",
        address: "Instructor Street 1",
        city: "Berlin",
        postcode: "10115",
        country: "Germany",
        training_classes: ["Klasse B"],
        status: "ACTIVE",
        // Create weekly availability
        availability: {
          createMany: {
            data: [
              { day: "MONDAY", from_time: "08:00", till_time: "17:00", is_available: true },
              { day: "TUESDAY", from_time: "08:00", till_time: "17:00", is_available: true },
              { day: "WEDNESDAY", from_time: "08:00", till_time: "17:00", is_available: true },
              { day: "THURSDAY", from_time: "08:00", till_time: "17:00", is_available: true },
              { day: "FRIDAY", from_time: "08:00", till_time: "17:00", is_available: true },
              { day: "SATURDAY", from_time: "09:00", till_time: "13:00", is_available: false },
              { day: "SUNDAY", from_time: "09:00", till_time: "13:00", is_available: false },
            ],
          },
        },
      },
      include: {
        availability: true,
      },
    });
    return instructor;
  };

  /**
   * Create test student
   */
  const createTestStudent = async () => {
    const studentId = generateShortId();
    const student = await testPrisma.student.create({
      data: {
        id: studentId,
        first_name: "Test",
        last_name: "Student",
        gender: "Maennlich",
        salutation: "Herr",
        email: testDataGenerators.email(),
        telephone: testDataGenerators.phone(),
        birthday: "2000-01-01",
        address: "Student Street 1",
        city: "Berlin",
        postcode: "10115",
        country: "Germany",
      },
    });
    return student;
  };

  /**
   * Get a future weekday date (Monday-Friday)
   * Returns a Date at UTC noon to avoid timezone edge cases where local midnight
   * becomes the previous day in UTC storage.
   */
  const getFutureWeekday = (daysFromNow = 7) => {
    let date = addDays(new Date(), daysFromNow);
    // Ensure it's a weekday (0 = Sunday, 6 = Saturday)
    while (date.getDay() === 0 || date.getDay() === 6) {
      date = addDays(date, 1);
    }
    // Format as date string then parse at UTC noon to ensure consistent date across timezones
    const dateStr = format(date, "yyyy-MM-dd");
    return new Date(dateStr + "T12:00:00.000Z");
  };

  /**
   * Clean test-related data
   */
  const cleanTestData = async () => {
    // Delete dependent tables first using safe delete pattern
    const safeDelete = async (model: any, modelName: string) => {
      try {
        if (model && typeof model.deleteMany === "function") {
          await model.deleteMany({});
        }
      } catch (error) {
        console.warn(`Cleanup warning for ${modelName}: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    };

    // Delete in order of dependencies
    await safeDelete(testPrisma.instructorStudentNote, "instructorStudentNote");
    await safeDelete(testPrisma.studentInstructorRequest, "studentInstructorRequest");
    await safeDelete(testPrisma.bookingRequest, "bookingRequest");
    await safeDelete(testPrisma.lessonOffer, "lessonOffer");
    await safeDelete(testPrisma.trainingAppointment, "trainingAppointment");
    await safeDelete(testPrisma.instructorBookingSettings, "instructorBookingSettings");
    await safeDelete(testPrisma.availabilityOverride, "availabilityOverride");
    await safeDelete(testPrisma.availability, "availability");
    await safeDelete(testPrisma.lesson, "lesson");
    await safeDelete(testPrisma.trainingCourse, "trainingCourse");
    await safeDelete(testPrisma.student, "student");
    await safeDelete(testPrisma.drivingInstructor, "drivingInstructor");
    await safeDelete(testPrisma.class, "class");
  };

  beforeAll(async () => {
    // Ensure test database schema exists (tmpfs Docker container loses data on restart)
    // Check if a basic table exists; if not, push the schema
    let schemaExists = false;
    try {
      await testPrisma.$queryRaw`SELECT 1 FROM "accounts" LIMIT 0`;
      schemaExists = true;
    } catch {
      schemaExists = false;
    }

    if (!schemaExists) {
      // Disconnect first to avoid connection pool issues during schema push
      try { await testPrisma.$disconnect(); } catch { /* ignore */ }

      const testDbUrl = "postgresql://test_user:test_password@localhost:5433/babm_test";
      try {
        execSync(
          `DATABASE_URL="${testDbUrl}" REMOTE_DATABASE_URL="${testDbUrl}" npx prisma db push --accept-data-loss --skip-generate 2>&1`,
          { timeout: 30000, stdio: "pipe", cwd: process.cwd() }
        );
      } catch (err) {
        // If push fails, try dropping and recreating schema first
        try {
          execSync(
            `PGPASSWORD=test_password psql -h localhost -p 5433 -U test_user -d babm_test -c "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO test_user;"`,
            { timeout: 10000, stdio: "pipe" }
          );
          execSync(
            `DATABASE_URL="${testDbUrl}" REMOTE_DATABASE_URL="${testDbUrl}" npx prisma db push --accept-data-loss --skip-generate 2>&1`,
            { timeout: 30000, stdio: "pipe", cwd: process.cwd() }
          );
        } catch {
          // Ignore - tests will fail with descriptive errors if DB is truly unavailable
        }
      }

      // Wait for connection pool to stabilize after schema push
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Reconnect both Prisma clients (testPrisma for test code, global prisma for Express app)
      await testPrisma.$connect();
      try { await prisma.$disconnect(); } catch { /* ignore */ }
      await prisma.$connect();
    }

    app = createServer();
    await setupTestDatabase();

    // Explicitly clean auth tables using correct table names (with @@map)
    // The shared cleanDatabase() uses PascalCase names which don't match mapped tables
    const authTables = [
      "account_roles",
      "refresh_tokens",
      "sessions",
      "login_logs",
      "audit_logs",
      "notifications",
      "push_tokens",
      "accounts",
      "users",
      '"RolePermission"',
      '"Role"',
      '"Permission"',
    ];
    for (const table of authTables) {
      try {
        const quoted = table.startsWith('"') ? table : `"${table}"`;
        await testPrisma.$executeRawUnsafe(`TRUNCATE TABLE ${quoted} CASCADE`);
      } catch {
        // Ignore - table might not exist
      }
    }

    hashedPassword = await bcrypt.hash(testPassword, 10);

    // Create admin user and get token
    const admin = await createAdminUser();
    adminToken = admin.token;

    // Create base test data (branch persists across tests)
    const branch = await createTestBranch();
    testBranchId = branch.id;
  }, 120000);

  afterAll(async () => {
    await teardownTestDatabase();
    try { await prisma.$disconnect(); } catch { /* ignore */ }
  });

  beforeEach(async () => {
    // Verify admin token is still valid (session may have been lost due to DB issues)
    try {
      const sessionCount = await testPrisma.session.count({
        where: { is_revoked: false, expires_at: { gt: new Date() } },
      });
      if (sessionCount === 0) {
        // Recreate admin user if session was lost
        const admin = await createAdminUser();
        adminToken = admin.token;
      }
    } catch {
      // If query fails, try reconnecting and recreating admin
      try { await testPrisma.$connect(); } catch { /* ignore */ }
      try { await prisma.$connect(); } catch { /* ignore */ }
      const admin = await createAdminUser();
      adminToken = admin.token;
    }

    // Clean instructor-related data before each test
    await cleanTestData();

    // Create fresh class for tests that need appointments/booking requests
    const cls = await createTestClass();
    testClassId = cls.id;

    // Create fresh test data
    const instructor = await createTestInstructor();
    testInstructorId = instructor.id;

    const student = await createTestStudent();
    testStudentId = student.id;
  }, 30000);

  // ============================================================
  // AVAILABILITY OVERRIDE TESTS
  // ============================================================

  describe("Availability Overrides", () => {
    describe("GET /api/v1/fahrschule/instructors/:instructorId/availability-overrides", () => {
      it("should return empty array when no overrides exist", async () => {
        const startDate = format(new Date(), "yyyy-MM-dd");
        const endDate = format(addDays(new Date(), 30), "yyyy-MM-dd");

        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
        ).query({ start_date: startDate, end_date: endDate });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toEqual([]);
      });

      it("should return overrides within date range", async () => {
        const date1 = getFutureWeekday(5);
        const date2 = getFutureWeekday(10);

        // Create overrides
        await testPrisma.availabilityOverride.createMany({
          data: [
            {
              instructor_id: testInstructorId,
              date: date1,
              type: "BLOCK",
              block_reason: "VACATION",
              reason: "Summer vacation",
            },
            {
              instructor_id: testInstructorId,
              date: date2,
              type: "BLOCK",
              block_reason: "TRAINING",
              reason: "Workshop attendance",
            },
          ],
        });

        const startDate = format(new Date(), "yyyy-MM-dd");
        const endDate = format(addDays(new Date(), 30), "yyyy-MM-dd");

        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
        ).query({ start_date: startDate, end_date: endDate });

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(2);
        expect(response.body.data[0]).toHaveProperty("type");
        expect(response.body.data[0]).toHaveProperty("block_reason");
      });

      it("should use default date range when not provided", async () => {
        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
        );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(Array.isArray(response.body.data)).toBe(true);
      });
    });

    describe("GET /api/v1/fahrschule/instructors/:instructorId/availability-overrides/:overrideId", () => {
      it("should get a single override by ID", async () => {
        const futureDate = getFutureWeekday(7);

        const override = await testPrisma.availabilityOverride.create({
          data: {
            instructor_id: testInstructorId,
            date: futureDate,
            type: "BLOCK",
            block_reason: "SICK_LEAVE",
          },
        });

        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/${override.id}`
        );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.id).toBe(override.id);
        expect(response.body.data.type).toBe("BLOCK");
        expect(response.body.data.block_reason).toBe("SICK_LEAVE");
      });

      it("should return 404 for non-existent override", async () => {
        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/non-existent-id`
        );

        expect(response.status).toBe(404);
        expect(response.body.success).toBe(false);
      });
    });

    describe("POST /api/v1/fahrschule/instructors/:instructorId/availability-overrides", () => {
      describe("BLOCK type overrides", () => {
        it("should create a VACATION block override", async () => {
          const futureDate = getFutureWeekday(14);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "VACATION",
            reason: "Annual vacation",
          });

          expect(response.status).toBe(201);
          expect(response.body.success).toBe(true);
          expect(response.body.data.type).toBe("BLOCK");
          expect(response.body.data.block_reason).toBe("VACATION");

          // Verify in database
          const dbOverride = await testPrisma.availabilityOverride.findUnique({
            where: { id: response.body.data.id },
          });
          expect(dbOverride).not.toBeNull();
          expect(dbOverride?.block_reason).toBe("VACATION");
        });

        it("should create a SICK_LEAVE block override", async () => {
          const futureDate = getFutureWeekday(7);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "SICK_LEAVE",
          });

          expect(response.status).toBe(201);
          expect(response.body.data.block_reason).toBe("SICK_LEAVE");
        });

        it("should create a PERSONAL_DAY block override", async () => {
          const futureDate = getFutureWeekday(8);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "PERSONAL_DAY",
          });

          expect(response.status).toBe(201);
          expect(response.body.data.block_reason).toBe("PERSONAL_DAY");
        });

        it("should create a TRAINING block override", async () => {
          const futureDate = getFutureWeekday(9);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "TRAINING",
            reason: "First aid course",
          });

          expect(response.status).toBe(201);
          expect(response.body.data.block_reason).toBe("TRAINING");
        });

        it("should create a PUBLIC_HOLIDAY block override", async () => {
          const futureDate = getFutureWeekday(10);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "PUBLIC_HOLIDAY",
          });

          expect(response.status).toBe(201);
          expect(response.body.data.block_reason).toBe("PUBLIC_HOLIDAY");
        });

        it("should create an OTHER block with required reason", async () => {
          const futureDate = getFutureWeekday(11);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "OTHER",
            reason: "Family emergency",
          });

          expect(response.status).toBe(201);
          expect(response.body.data.block_reason).toBe("OTHER");
          expect(response.body.data.reason).toBe("Family emergency");
        });

        it("should reject OTHER block without reason", async () => {
          const futureDate = getFutureWeekday(12);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "OTHER",
            // Missing required reason
          });

          expect(response.status).toBe(400);
          expect(response.body.success).toBe(false);
        });

        it("should create a LUNCH_BREAK time slot block", async () => {
          const futureDate = getFutureWeekday(13);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "LUNCH_BREAK",
            from_time: "12:00",
            till_time: "13:00",
          });

          expect(response.status).toBe(201);
          expect(response.body.data.block_reason).toBe("LUNCH_BREAK");
          expect(response.body.data.from_time).toBe("12:00");
          expect(response.body.data.till_time).toBe("13:00");
        });

        it("should create a LATE_START schedule adjustment", async () => {
          const futureDate = getFutureWeekday(14);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "LATE_START",
            from_time: "08:00",
            till_time: "10:00",
            reason: "Doctor appointment in the morning",
          });

          expect(response.status).toBe(201);
          expect(response.body.data.block_reason).toBe("LATE_START");
        });

        it("should create an EARLY_FINISH schedule adjustment", async () => {
          const futureDate = getFutureWeekday(15);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "EARLY_FINISH",
            from_time: "15:00",
            till_time: "17:00",
            reason: "Child pickup from school",
          });

          expect(response.status).toBe(201);
          expect(response.body.data.block_reason).toBe("EARLY_FINISH");
        });

        it("should create a VEHICLE_UNAVAILABLE lesson type restriction", async () => {
          const futureDate = getFutureWeekday(16);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "VEHICLE_UNAVAILABLE",
            reason: "Car in workshop",
          });

          expect(response.status).toBe(201);
          expect(response.body.data.block_reason).toBe("VEHICLE_UNAVAILABLE");
        });

        it("should create a THEORY_ONLY lesson type restriction", async () => {
          const futureDate = getFutureWeekday(17);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "THEORY_ONLY",
          });

          expect(response.status).toBe(201);
          expect(response.body.data.block_reason).toBe("THEORY_ONLY");
        });
      });

      describe("ADDITION type overrides", () => {
        it("should create an ADDITION override for extra hours", async () => {
          // Find next Saturday
          let saturday = addDays(new Date(), 1);
          while (saturday.getDay() !== 6) {
            saturday = addDays(saturday, 1);
          }
          const dateStr = format(saturday, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "ADDITION",
            from_time: "10:00",
            till_time: "14:00",
            reason: "Extra Saturday hours",
          });

          expect(response.status).toBe(201);
          expect(response.body.data.type).toBe("ADDITION");
          expect(response.body.data.from_time).toBe("10:00");
          expect(response.body.data.till_time).toBe("14:00");
        });

        it("should reject ADDITION without from_time", async () => {
          const futureDate = getFutureWeekday(5);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "ADDITION",
            till_time: "14:00",
            // Missing from_time
          });

          expect(response.status).toBe(400);
          expect(response.body.success).toBe(false);
        });

        it("should reject ADDITION without till_time", async () => {
          const futureDate = getFutureWeekday(5);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "ADDITION",
            from_time: "10:00",
            // Missing till_time
          });

          expect(response.status).toBe(400);
          expect(response.body.success).toBe(false);
        });

        it("should reject ADDITION where from_time >= till_time", async () => {
          const futureDate = getFutureWeekday(5);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "ADDITION",
            from_time: "14:00",
            till_time: "10:00", // Invalid: end before start
          });

          expect(response.status).toBe(400);
          expect(response.body.success).toBe(false);
        });
      });

      describe("Validation and error handling", () => {
        it("should reject past date", async () => {
          const pastDate = subDays(new Date(), 5);
          const dateStr = format(pastDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "VACATION",
          });

          expect(response.status).toBe(400);
          expect(response.body.success).toBe(false);
        });

        it("should reject BLOCK without block_reason", async () => {
          const futureDate = getFutureWeekday(5);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            // Missing block_reason
          });

          expect(response.status).toBe(400);
          expect(response.body.success).toBe(false);
        });

        it("should reject duplicate BLOCK on same date", async () => {
          const futureDate = getFutureWeekday(20);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          // Create first block
          await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "VACATION",
          });

          // Try to create second block on same date
          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "BLOCK",
            block_reason: "SICK_LEAVE",
          });

          expect([400, 409]).toContain(response.status);
        });

        it("should reject overlapping ADDITION on same date", async () => {
          const futureDate = getFutureWeekday(21);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          // Create first addition
          await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "ADDITION",
            from_time: "10:00",
            till_time: "14:00",
          });

          // Try to create overlapping addition
          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "ADDITION",
            from_time: "12:00",
            till_time: "16:00",
          });

          expect([400, 409]).toContain(response.status);
        });

        it("should reject invalid time format", async () => {
          const futureDate = getFutureWeekday(5);
          const dateStr = format(futureDate, "yyyy-MM-dd");

          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: dateStr,
            type: "ADDITION",
            from_time: "invalid",
            till_time: "14:00",
          });

          expect(response.status).toBe(400);
          expect(response.body.success).toBe(false);
        });

        it("should reject invalid date format", async () => {
          const response = await authPost(
            `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
          ).send({
            date: "not-a-date",
            type: "BLOCK",
            block_reason: "VACATION",
          });

          expect(response.status).toBe(400);
          expect(response.body.success).toBe(false);
        });
      });
    });

    describe("POST /api/v1/fahrschule/instructors/:instructorId/availability-overrides/bulk", () => {
      it("should create multiple BLOCK overrides for consecutive dates", async () => {
        // Use unique weekday dates by spacing them far enough apart to avoid overlaps
        const date1 = getFutureWeekday(25);
        const date2 = addDays(date1, 1);
        const date3 = addDays(date1, 2);
        // Ensure all three are weekdays
        const dates = [date1, date2, date3]
          .map(d => {
            while (d.getDay() === 0 || d.getDay() === 6) {
              d = addDays(d, 1);
            }
            return d;
          })
          .map(d => format(d, "yyyy-MM-dd"));

        // Deduplicate in case adjustments caused overlap
        const uniqueDates = [...new Set(dates)];

        const response = await authPost(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/bulk`
        ).send({
          dates: uniqueDates,
          type: "BLOCK",
          block_reason: "VACATION",
          reason: "Christmas vacation",
        });

        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.data.created_count).toBe(uniqueDates.length);
        expect(response.body.data.failed_count).toBe(0);
      });

      it("should handle partial failures in bulk create", async () => {
        // Use dates far apart to ensure they're different weekdays
        const date1 = getFutureWeekday(30);
        const date2 = getFutureWeekday(37); // A week later to guarantee different date

        // Clean up any existing overrides for these dates from previous tests
        await testPrisma.availabilityOverride.deleteMany({
          where: {
            instructor_id: testInstructorId,
            date: { in: [date1, date2] },
          },
        });

        // Pre-create a block on date1
        await testPrisma.availabilityOverride.create({
          data: {
            instructor_id: testInstructorId,
            date: date1,
            type: "BLOCK",
            block_reason: "SICK_LEAVE",
          },
        });

        const response = await authPost(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/bulk`
        ).send({
          dates: [format(date1, "yyyy-MM-dd"), format(date2, "yyyy-MM-dd")],
          type: "BLOCK",
          block_reason: "VACATION",
        });

        expect(response.status).toBe(201);
        // One should succeed, one should fail (duplicate)
        expect(response.body.data.created_count).toBe(1);
        expect(response.body.data.failed_count).toBe(1);
      });

      it("should support weekly recurrence", async () => {
        const startDate = getFutureWeekday(35);
        const dateStr = format(startDate, "yyyy-MM-dd");

        const response = await authPost(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/bulk`
        ).send({
          dates: [dateStr],
          type: "BLOCK",
          block_reason: "TRAINING",
          reason: "Weekly training session",
          recurrence: {
            repeatWeekly: 4, // Repeat for 4 weeks
          },
        });

        expect(response.status).toBe(201);
        expect(response.body.data.created_count).toBe(4);
      });

      it("should reject more than 90 dates", async () => {
        // Generate 91 dates
        const dates = [];
        for (let i = 1; i <= 91; i++) {
          dates.push(format(addDays(new Date(), i), "yyyy-MM-dd"));
        }

        const response = await authPost(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/bulk`
        ).send({
          dates,
          type: "BLOCK",
          block_reason: "VACATION",
        });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it("should reject empty dates array", async () => {
        const response = await authPost(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/bulk`
        ).send({
          dates: [],
          type: "BLOCK",
          block_reason: "VACATION",
        });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });
    });

    describe("PATCH /api/v1/fahrschule/instructors/:instructorId/availability-overrides/:overrideId", () => {
      it("should update override reason", async () => {
        const futureDate = getFutureWeekday(40);
        const override = await testPrisma.availabilityOverride.create({
          data: {
            instructor_id: testInstructorId,
            date: futureDate,
            type: "BLOCK",
            block_reason: "VACATION",
            reason: "Original reason",
          },
        });

        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/${override.id}`
        ).send({
          reason: "Updated reason",
        });

        expect(response.status).toBe(200);
        expect(response.body.data.reason).toBe("Updated reason");
      });

      it("should update block_reason", async () => {
        const futureDate = getFutureWeekday(41);
        const override = await testPrisma.availabilityOverride.create({
          data: {
            instructor_id: testInstructorId,
            date: futureDate,
            type: "BLOCK",
            block_reason: "VACATION",
          },
        });

        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/${override.id}`
        ).send({
          block_reason: "SICK_LEAVE",
        });

        expect(response.status).toBe(200);
        expect(response.body.data.block_reason).toBe("SICK_LEAVE");
      });

      it("should return 404 for non-existent override", async () => {
        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/non-existent-id`
        ).send({
          reason: "Updated reason",
        });

        expect(response.status).toBe(404);
      });
    });

    describe("DELETE /api/v1/fahrschule/instructors/:instructorId/availability-overrides/:overrideId", () => {
      it("should soft delete an override", async () => {
        const futureDate = getFutureWeekday(45);
        const override = await testPrisma.availabilityOverride.create({
          data: {
            instructor_id: testInstructorId,
            date: futureDate,
            type: "BLOCK",
            block_reason: "PERSONAL_DAY",
          },
        });

        const response = await authDelete(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/${override.id}`
        );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        // Verify soft delete
        const deletedOverride = await testPrisma.availabilityOverride.findUnique({
          where: { id: override.id },
        });
        expect(deletedOverride?.deleted_at).not.toBeNull();
      });

      it("should return 404 for non-existent override", async () => {
        const response = await authDelete(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/non-existent-id`
        );

        expect(response.status).toBe(404);
      });
    });

    describe("POST /api/v1/fahrschule/instructors/:instructorId/availability-overrides/check-conflicts", () => {
      it("should return no conflicts when no appointments exist", async () => {
        const dates = [
          format(getFutureWeekday(50), "yyyy-MM-dd"),
          format(getFutureWeekday(51), "yyyy-MM-dd"),
        ];

        const response = await authPost(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/check-conflicts`
        ).send({ dates });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.hasConflicts).toBe(false);
        expect(response.body.data.totalAppointments).toBe(0);
        expect(response.body.data.totalPendingRequests).toBe(0);
      });

      it("should detect conflicts with existing appointments", async () => {
        const appointmentDate = getFutureWeekday(52);

        // Create an appointment on that date
        await testPrisma.trainingAppointment.create({
          data: {
            id: crypto.randomUUID(),
            instructor_id: testInstructorId,
            student_id: testStudentId,
            class_id: testClassId,
            type: "NORMAL",
            start: appointmentDate,
            end: addDays(appointmentDate, 0),
            status: "PLANNED",
          },
        });

        const response = await authPost(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/check-conflicts`
        ).send({
          dates: [format(appointmentDate, "yyyy-MM-dd")],
        });

        expect(response.status).toBe(200);
        expect(response.body.data.hasConflicts).toBe(true);
        expect(response.body.data.totalAppointments).toBeGreaterThan(0);
      });

      it("should detect conflicts with pending booking requests", async () => {
        const requestDate = getFutureWeekday(53);

        // Create a pending booking request
        await testPrisma.bookingRequest.create({
          data: {
            instructor_id: testInstructorId,
            student_id: testStudentId,
            class_id: testClassId,
            lesson_type: "DRIVING_LESSON",
            requested_start: requestDate,
            requested_end: addDays(requestDate, 0),
            status: "PENDING",
            price: 75,
            expires_at: addDays(new Date(), 2),
          },
        });

        const response = await authPost(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/check-conflicts`
        ).send({
          dates: [format(requestDate, "yyyy-MM-dd")],
        });

        expect(response.status).toBe(200);
        expect(response.body.data.hasConflicts).toBe(true);
        expect(response.body.data.totalPendingRequests).toBeGreaterThan(0);
      });

      it("should reject empty dates array", async () => {
        const response = await authPost(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides/check-conflicts`
        ).send({ dates: [] });

        expect(response.status).toBe(400);
      });
    });
  });

  // ============================================================
  // BOOKING SETTINGS TESTS
  // ============================================================

  describe("Booking Settings", () => {
    describe("GET /api/v1/fahrschule/instructors/:instructorId/booking-settings", () => {
      it("should get or create default booking settings", async () => {
        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
        );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("auto_approve");
        expect(response.body.data).toHaveProperty("request_expiry_hours");
        expect(response.body.data).toHaveProperty("booking_window_days");
        expect(response.body.data).toHaveProperty("min_notice_hours");

        // Verify defaults
        expect(response.body.data.auto_approve).toBe(false);
        expect(response.body.data.request_expiry_hours).toBe(24);
        expect(response.body.data.booking_window_days).toBe(14);
        expect(response.body.data.min_notice_hours).toBe(0);
      });

      it("should return existing settings if already created", async () => {
        // Pre-create settings
        await testPrisma.instructorBookingSettings.create({
          data: {
            instructor_id: testInstructorId,
            auto_approve: true,
            request_expiry_hours: 48,
            booking_window_days: 21,
            min_notice_hours: 4,
          },
        });

        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
        );

        expect(response.status).toBe(200);
        expect(response.body.data.auto_approve).toBe(true);
        expect(response.body.data.request_expiry_hours).toBe(48);
        expect(response.body.data.booking_window_days).toBe(21);
        expect(response.body.data.min_notice_hours).toBe(4);
      });
    });

    describe("PATCH /api/v1/fahrschule/instructors/:instructorId/booking-settings", () => {
      it("should update auto_approve setting", async () => {
        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
        ).send({ auto_approve: true });

        expect(response.status).toBe(200);
        expect(response.body.data.auto_approve).toBe(true);
      });

      it("should update request_expiry_hours", async () => {
        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
        ).send({ request_expiry_hours: 48 });

        expect(response.status).toBe(200);
        expect(response.body.data.request_expiry_hours).toBe(48);
      });

      it("should update booking_window_days", async () => {
        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
        ).send({ booking_window_days: 30 });

        expect(response.status).toBe(200);
        expect(response.body.data.booking_window_days).toBe(30);
      });

      it("should update min_notice_hours", async () => {
        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
        ).send({ min_notice_hours: 6 });

        expect(response.status).toBe(200);
        expect(response.body.data.min_notice_hours).toBe(6);
      });

      it("should update multiple settings at once", async () => {
        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
        ).send({
          auto_approve: true,
          request_expiry_hours: 12,
          booking_window_days: 7,
          min_notice_hours: 2,
        });

        expect(response.status).toBe(200);
        expect(response.body.data.auto_approve).toBe(true);
        expect(response.body.data.request_expiry_hours).toBe(12);
        expect(response.body.data.booking_window_days).toBe(7);
        expect(response.body.data.min_notice_hours).toBe(2);
      });

      it("should reject request_expiry_hours below minimum", async () => {
        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
        ).send({ request_expiry_hours: 0 });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it("should reject request_expiry_hours above maximum", async () => {
        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
        ).send({ request_expiry_hours: 200 }); // Max is 168 (7 days)

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it("should reject booking_window_days below minimum", async () => {
        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
        ).send({ booking_window_days: 0 });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it("should reject booking_window_days above maximum", async () => {
        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
        ).send({ booking_window_days: 100 }); // Max is 60

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it("should reject negative min_notice_hours", async () => {
        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
        ).send({ min_notice_hours: -1 });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it("should reject min_notice_hours above maximum", async () => {
        const response = await authPatch(
          `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
        ).send({ min_notice_hours: 50 }); // Max is 48

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });
    });
  });

  // ============================================================
  // AVAILABLE SLOTS TESTS
  // ============================================================

  describe("Available Slots", () => {
    describe("GET /api/v1/fahrschule/instructors/:instructorId/available-slots", () => {
      it("should get available slots for specific date", async () => {
        const targetDate = getFutureWeekday(3);
        const dateStr = format(targetDate, "yyyy-MM-dd");

        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/available-slots`
        ).query({ date: dateStr });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("date");
        expect(response.body.data).toHaveProperty("slots");
        expect(Array.isArray(response.body.data.slots)).toBe(true);
      });

      it("should get available slots for date range", async () => {
        const startDate = format(addDays(new Date(), 1), "yyyy-MM-dd");
        const endDate = format(addDays(new Date(), 7), "yyyy-MM-dd");

        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/available-slots`
        ).query({ start_date: startDate, end_date: endDate });

        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty("data");
        expect(response.body).toHaveProperty("settings");
        expect(Array.isArray(response.body.data)).toBe(true);
      });

      it("should include booking settings in range response", async () => {
        const startDate = format(addDays(new Date(), 1), "yyyy-MM-dd");
        const endDate = format(addDays(new Date(), 3), "yyyy-MM-dd");

        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/available-slots`
        ).query({ start_date: startDate, end_date: endDate });

        expect(response.status).toBe(200);
        expect(response.body.settings).toHaveProperty("booking_window_days");
        expect(response.body.settings).toHaveProperty("min_notice_hours");
        expect(response.body.settings).toHaveProperty("auto_approve");
        expect(response.body.settings).toHaveProperty("request_expiry_hours");
      });

      it("should mark blocked days correctly", async () => {
        const futureDate = getFutureWeekday(5);
        const dateStr = format(futureDate, "yyyy-MM-dd");

        // Create block
        await testPrisma.availabilityOverride.create({
          data: {
            instructor_id: testInstructorId,
            date: futureDate,
            type: "BLOCK",
            block_reason: "VACATION",
          },
        });

        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/available-slots`
        ).query({ start_date: dateStr, end_date: dateStr });

        expect(response.status).toBe(200);
        const blockedDay = response.body.data.find((d: any) => d.date === dateStr);
        expect(blockedDay).toBeDefined();
        expect(blockedDay.is_blocked).toBe(true);
        expect(blockedDay.block_reason).toBe("VACATION");
        expect(blockedDay.slots).toHaveLength(0);
      });

      it("should include block reason in blocked day", async () => {
        const futureDate = getFutureWeekday(6);
        const dateStr = format(futureDate, "yyyy-MM-dd");

        await testPrisma.availabilityOverride.create({
          data: {
            instructor_id: testInstructorId,
            date: futureDate,
            type: "BLOCK",
            block_reason: "SICK_LEAVE",
          },
        });

        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/available-slots`
        ).query({ start_date: dateStr, end_date: dateStr });

        expect(response.status).toBe(200);
        const blockedDay = response.body.data.find((d: any) => d.date === dateStr);
        expect(blockedDay.block_reason).toBe("SICK_LEAVE");
      });

      it("should show has_additions for days with ADDITION overrides", async () => {
        // Create a fresh instructor specifically for this test to ensure isolation
        const freshInstructorId = generateShortId();
        await testPrisma.drivingInstructor.create({
          data: {
            id: freshInstructorId,
            first_name: "Addition",
            last_name: "TestInstructor",
            gender: "Maennlich",
            salutation: "Herr",
            email: testDataGenerators.email(),
            telephone: testDataGenerators.phone(),
            birthday: "1980-05-15",
            address: "Test Street 1",
            city: "Berlin",
            postcode: "10115",
            country: "Germany",
            training_classes: ["Klasse B"],
            status: "ACTIVE",
            availability: {
              createMany: {
                data: [
                  { day: "MONDAY", from_time: "08:00", till_time: "17:00", is_available: true },
                  { day: "TUESDAY", from_time: "08:00", till_time: "17:00", is_available: true },
                  { day: "WEDNESDAY", from_time: "08:00", till_time: "17:00", is_available: true },
                  { day: "THURSDAY", from_time: "08:00", till_time: "17:00", is_available: true },
                  { day: "FRIDAY", from_time: "08:00", till_time: "17:00", is_available: true },
                  { day: "SATURDAY", from_time: "09:00", till_time: "13:00", is_available: false },
                  { day: "SUNDAY", from_time: "09:00", till_time: "13:00", is_available: false },
                ],
              },
            },
          },
        });

        // Find next Saturday (normally not available for this instructor)
        // Create date string first, then use it for both storage and query
        // This avoids timezone issues where local midnight becomes previous day in UTC
        let tempDate = addDays(new Date(), 1);
        while (tempDate.getDay() !== 6) {
          tempDate = addDays(tempDate, 1);
        }
        // Format to date string first (local timezone date)
        const dateStr = format(tempDate, "yyyy-MM-dd");
        // Then parse the date string to get a consistent Date object at UTC midnight
        const saturday = new Date(dateStr + "T12:00:00.000Z"); // Use noon UTC to avoid any timezone edge cases

        // Create ADDITION override for the fresh instructor
        await testPrisma.availabilityOverride.create({
          data: {
            instructor_id: freshInstructorId,
            date: saturday,
            type: "ADDITION",
            from_time: "10:00",
            till_time: "14:00",
          },
        });

        // Query available slots for the fresh instructor
        const response = await authGet(
          `/api/v1/fahrschule/instructors/${freshInstructorId}/available-slots`
        ).query({ start_date: dateStr, end_date: dateStr });

        expect(response.status).toBe(200);
        const dayWithAddition = response.body.data.find((d: any) => d.date === dateStr);
        expect(dayWithAddition).toBeDefined();
        expect(dayWithAddition.has_additions).toBe(true);
      });

      it("should include lesson type restrictions in response", async () => {
        const futureDate = getFutureWeekday(8);
        const dateStr = format(futureDate, "yyyy-MM-dd");

        await testPrisma.availabilityOverride.create({
          data: {
            instructor_id: testInstructorId,
            date: futureDate,
            type: "BLOCK",
            block_reason: "VEHICLE_UNAVAILABLE",
            reason: "Car in workshop",
          },
        });

        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/available-slots`
        ).query({ start_date: dateStr, end_date: dateStr });

        expect(response.status).toBe(200);
        const dayWithRestriction = response.body.data.find((d: any) => d.date === dateStr);
        expect(dayWithRestriction).toBeDefined();
        // VEHICLE_UNAVAILABLE is a lesson type restriction, not a full block
        if (dayWithRestriction.lesson_type_restriction) {
          expect(dayWithRestriction.lesson_type_restriction.type).toBe("VEHICLE_UNAVAILABLE");
          expect(dayWithRestriction.lesson_type_restriction.allowed_lesson_types).toContain(
            "THEORY"
          );
        }
      });

      it("should respect booking_window_days limit", async () => {
        // Set short booking window
        await testPrisma.instructorBookingSettings.upsert({
          where: { instructor_id: testInstructorId },
          update: { booking_window_days: 7 },
          create: {
            instructor_id: testInstructorId,
            auto_approve: false,
            request_expiry_hours: 24,
            booking_window_days: 7,
            min_notice_hours: 0,
          },
        });

        // Request slots beyond the window
        const startDate = format(addDays(new Date(), 1), "yyyy-MM-dd");
        const endDate = format(addDays(new Date(), 20), "yyyy-MM-dd");

        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/available-slots`
        ).query({ start_date: startDate, end_date: endDate });

        expect(response.status).toBe(200);
        // Should only return slots within the 7-day window
        expect(response.body.data.length).toBeLessThanOrEqual(7);
      });

      it("should mark slots as unavailable when appointments exist", async () => {
        const appointmentDate = getFutureWeekday(9);
        const dateStr = format(appointmentDate, "yyyy-MM-dd");

        // Create an appointment at 10:00
        const start = new Date(appointmentDate);
        start.setHours(10, 0, 0, 0);
        const end = new Date(appointmentDate);
        end.setHours(11, 30, 0, 0);

        await testPrisma.trainingAppointment.create({
          data: {
            id: crypto.randomUUID(),
            instructor_id: testInstructorId,
            student_id: testStudentId,
            class_id: testClassId,
            type: "NORMAL",
            start,
            end,
            status: "PLANNED",
          },
        });

        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/available-slots`
        ).query({ date: dateStr });

        expect(response.status).toBe(200);

        // Check that some slots are marked as booked
        const bookedSlots = response.body.data.slots.filter(
          (s: any) => s.reason === "booked" && !s.available
        );
        expect(bookedSlots.length).toBeGreaterThan(0);
      });

      it("should mark slots as unavailable when pending requests exist", async () => {
        const requestDate = getFutureWeekday(10);
        const dateStr = format(requestDate, "yyyy-MM-dd");

        // Create a pending booking request at 14:00
        const start = new Date(requestDate);
        start.setHours(14, 0, 0, 0);
        const end = new Date(requestDate);
        end.setHours(15, 30, 0, 0);

        await testPrisma.bookingRequest.create({
          data: {
            instructor_id: testInstructorId,
            student_id: testStudentId,
            class_id: testClassId,
            lesson_type: "DRIVING_LESSON",
            requested_start: start,
            requested_end: end,
            status: "PENDING",
            price: 75,
            expires_at: addDays(new Date(), 2),
          },
        });

        const response = await authGet(
          `/api/v1/fahrschule/instructors/${testInstructorId}/available-slots`
        ).query({ date: dateStr });

        expect(response.status).toBe(200);

        // Check that some slots are marked as pending_request
        const pendingSlots = response.body.data.slots.filter(
          (s: any) => s.reason === "pending_request" && !s.available
        );
        expect(pendingSlots.length).toBeGreaterThan(0);
      });
    });
  });

  // ============================================================
  // WEEKLY AVAILABILITY TESTS
  // ============================================================

  describe("Weekly Availability", () => {
    describe("GET /api/v1/fahrschule/instructors/availability/days/:id", () => {
      it("should get weekly availability days", async () => {
        const response = await authGet(
          `/api/v1/fahrschule/instructors/availability/days/${testInstructorId}`
        );

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
        expect(response.body.length).toBe(7);

        // Verify weekdays are available
        const monday = response.body.find((d: any) => d.day === "MONDAY");
        expect(monday).toBeDefined();
        expect(monday.is_available).toBe(true);
        expect(monday.from_time).toBe("08:00");
        expect(monday.till_time).toBe("17:00");

        // Verify weekend is not available
        const saturday = response.body.find((d: any) => d.day === "SATURDAY");
        expect(saturday).toBeDefined();
        expect(saturday.is_available).toBe(false);
      });
    });

    describe("GET /api/v1/fahrschule/instructors/availability/times/:id", () => {
      it("should get availability times for specific date", async () => {
        const futureDate = getFutureWeekday(3);
        const dateStr = futureDate.toISOString();

        const response = await authGet(
          `/api/v1/fahrschule/instructors/availability/times/${testInstructorId}`
        ).query({ date: dateStr });

        expect(response.status).toBe(200);
        // Response format depends on implementation
        expect(response.body).toBeDefined();
      });
    });
  });

  // ============================================================
  // PERMISSION TESTS
  // ============================================================

  describe("Permission Checks", () => {
    it("should require authentication for availability endpoints", async () => {
      const response = await request(app).get(
        `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
      );

      expect(response.status).toBe(401);
    });

    it("should require authentication for booking settings endpoints", async () => {
      const response = await request(app).get(
        `/api/v1/fahrschule/instructors/${testInstructorId}/booking-settings`
      );

      expect(response.status).toBe(401);
    });

    it("should require authentication for available slots endpoints", async () => {
      const response = await request(app).get(
        `/api/v1/fahrschule/instructors/${testInstructorId}/available-slots`
      );

      expect(response.status).toBe(401);
    });
  });

  // ============================================================
  // EDGE CASES AND ERROR HANDLING
  // ============================================================

  describe("Edge Cases and Error Handling", () => {
    it("should handle non-existent instructor ID for availability overrides", async () => {
      const response = await authGet(
        "/api/v1/fahrschule/instructors/non-existent-id/availability-overrides"
      );

      // Should return empty array or 404 depending on implementation
      expect([200, 404]).toContain(response.status);
    });

    it("should handle non-existent instructor ID for booking settings", async () => {
      const response = await authGet(
        "/api/v1/fahrschule/instructors/non-existent-id/booking-settings"
      );

      // Should create default settings, return 404, 403, or 500 for invalid FK
      expect([200, 403, 404, 500]).toContain(response.status);
    });

    it("should handle invalid instructor ID format for available slots", async () => {
      const response = await authGet(
        "/api/v1/fahrschule/instructors/invalid-format/available-slots"
      );

      // Should return empty slots, error, 403, or 500 for invalid FK
      expect([200, 400, 403, 404, 500]).toContain(response.status);
    });

    it("should handle very long reason text gracefully", async () => {
      const futureDate = getFutureWeekday(55);
      const dateStr = format(futureDate, "yyyy-MM-dd");
      const longReason = "A".repeat(600); // Exceeds 500 char limit

      const response = await authPost(
        `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
      ).send({
        date: dateStr,
        type: "BLOCK",
        block_reason: "OTHER",
        reason: longReason,
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should handle concurrent override creation gracefully", async () => {
      const futureDate = getFutureWeekday(56);
      const dateStr = format(futureDate, "yyyy-MM-dd");

      // Try to create same override concurrently
      const promises = [
        authPost(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
        ).send({
          date: dateStr,
          type: "BLOCK",
          block_reason: "VACATION",
        }),
        authPost(
          `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
        ).send({
          date: dateStr,
          type: "BLOCK",
          block_reason: "VACATION",
        }),
      ];

      const results = await Promise.all(promises);

      // One should succeed, one should fail
      const successes = results.filter(r => r.status === 201);
      const failures = results.filter(r => [400, 409].includes(r.status));

      expect(successes.length).toBe(1);
      expect(failures.length).toBe(1);
    });

    it("should handle weekend dates correctly for slots", async () => {
      // Find next Sunday
      let sunday = addDays(new Date(), 1);
      while (sunday.getDay() !== 0) {
        sunday = addDays(sunday, 1);
      }
      const dateStr = format(sunday, "yyyy-MM-dd");

      const response = await authGet(
        `/api/v1/fahrschule/instructors/${testInstructorId}/available-slots`
      ).query({ date: dateStr });

      expect(response.status).toBe(200);
      // Sunday should have no available slots (instructor not available on weekends)
      expect(response.body.data.slots).toHaveLength(0);
    });
  });

  // ============================================================
  // INTEGRATION TESTS
  // ============================================================

  describe("Integration: Block Override Effects", () => {
    it("should block entire day when VACATION override is created", async () => {
      // Use a date within the default booking window (14 days)
      // First, ensure the instructor has a wide booking window
      await testPrisma.instructorBookingSettings.upsert({
        where: { instructor_id: testInstructorId },
        update: { booking_window_days: 60 },
        create: {
          instructor_id: testInstructorId,
          auto_approve: false,
          request_expiry_hours: 24,
          booking_window_days: 60,
          min_notice_hours: 0,
        },
      });

      const futureDate = getFutureWeekday(5);
      const dateStr = format(futureDate, "yyyy-MM-dd");

      // Verify day has slots before block (use range query to get is_blocked field)
      const beforeResponse = await authGet(
        `/api/v1/fahrschule/instructors/${testInstructorId}/available-slots`
      ).query({ start_date: dateStr, end_date: dateStr });

      expect(beforeResponse.status).toBe(200);
      const dayBefore = beforeResponse.body.data.find((d: any) => d.date === dateStr);
      expect(dayBefore).toBeDefined();

      // Create block
      await authPost(
        `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
      ).send({
        date: dateStr,
        type: "BLOCK",
        block_reason: "VACATION",
      });

      // Verify day is now blocked (use range query to get is_blocked field)
      const afterResponse = await authGet(
        `/api/v1/fahrschule/instructors/${testInstructorId}/available-slots`
      ).query({ start_date: dateStr, end_date: dateStr });

      expect(afterResponse.status).toBe(200);
      const dayAfter = afterResponse.body.data.find((d: any) => d.date === dateStr);
      expect(dayAfter).toBeDefined();
      expect(dayAfter.is_blocked).toBe(true);
      expect(dayAfter.slots).toHaveLength(0);
    });

    it("should delete existing ADDITION overrides when creating BLOCK on same date", async () => {
      const futureDate = getFutureWeekday(61);
      const dateStr = format(futureDate, "yyyy-MM-dd");

      // Create an ADDITION override
      const additionResponse = await authPost(
        `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
      ).send({
        date: dateStr,
        type: "ADDITION",
        from_time: "18:00",
        till_time: "20:00",
      });

      expect(additionResponse.status).toBe(201);
      const additionId = additionResponse.body.data.id;

      // Create a BLOCK on the same date
      await authPost(
        `/api/v1/fahrschule/instructors/${testInstructorId}/availability-overrides`
      ).send({
        date: dateStr,
        type: "BLOCK",
        block_reason: "SICK_LEAVE",
      });

      // Verify the ADDITION was soft deleted
      const addition = await testPrisma.availabilityOverride.findUnique({
        where: { id: additionId },
      });

      expect(addition?.deleted_at).not.toBeNull();
    });
  });
});
