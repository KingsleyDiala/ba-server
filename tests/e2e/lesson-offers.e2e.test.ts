/**
 * E2E Test: Lesson Offers (Real Database)
 *
 * Comprehensive tests for instructor-initiated lesson offers:
 * - Instructor creates lesson offer for student
 * - Student views available offers
 * - Student accepts offer (creates lesson/appointment)
 * - Student declines offer
 * - Offer expiration handling
 * - Cannot accept already taken/expired offer
 * - Conflict detection (instructor/student/vehicle)
 * - Permission checks and authorization
 * - Notification creation
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
 */

import { jest, describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import request from "supertest";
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
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import type { Express } from "express";
import { Decimal } from "@prisma/client/runtime/library";
import { PriceListEntryCategory, BookingRequestStatus } from "@prisma/client";
import { addHours, addMinutes, subHours } from "date-fns";

// JWT secret must match what the app uses (from .env.test / jest.setup.ts)
const JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret";

// Increase default timeout for E2E tests (database operations can be slow)
jest.setTimeout(60000);

// Check database availability before running tests
let dbAvailable = false;
try {
  dbAvailable = await isDatabaseAvailable();
} catch {
  dbAvailable = false;
}

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Lesson Offers (Real Database)", () => {
  let app: Express;
  const testPassword = "Test@Password123";
  let hashedPassword: string;

  // Shared test fixtures
  let testClass: { id: string; name: string };
  let testPriceListEntryType: { id: string; name: string; category: PriceListEntryCategory };
  let testTrainingHours: { id: string };

  // Helper to generate short ID for Student/Instructor (VarChar(10))
  const generateShortId = () => {
    return Math.random().toString(36).substring(2, 12).toUpperCase();
  };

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

  // Helper to create an access token directly (bypasses login endpoint)
  // Creates a Session record in the database and signs a JWT with the correct payload format
  const createTokenForAccount = async (account: {
    id: string;
    email: string;
    entity_type: string;
    entity_id: string;
  }): Promise<string> => {
    // Create a session record in the database (required by verifyAccessToken)
    const sessionExpiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000); // 6 hours
    const sessionToken = uuidv4();

    const session = await testPrisma.session.create({
      data: {
        account_id: account.id,
        token: sessionToken,
        expires_at: sessionExpiresAt,
        is_revoked: false,
        ip_address: "127.0.0.1",
        user_agent: "jest-test-runner",
      },
    });

    // Sign the JWT with the correct AccessTokenPayload format
    const accessToken = jwt.sign(
      {
        account_id: account.id,
        entity_type: account.entity_type,
        entity_id: account.entity_id,
        email: account.email,
        session_id: session.id,
        type: "access",
        jti: uuidv4(),
      },
      JWT_SECRET,
      { expiresIn: "15m" }
    );

    return accessToken;
  };

  // Helper to create test class with pricing
  const createTestClassWithPricing = async () => {
    const className = `Class B ${Date.now()}`;
    const classRecord = await testPrisma.class.create({
      data: {
        name: className,
        description: "Standard driving license",
        category: "PKW",
      },
    });

    // Create price list entry type (driving lesson type/product)
    const entryType = await testPrisma.priceListEntryType.create({
      data: {
        name: `Fahrstunde ${Date.now()}`,
        description: "Standard driving lesson",
        category: PriceListEntryCategory.PRACTICE,
      },
    });

    // Create tax rate for price list item
    const taxRate = await testPrisma.taxRate.create({
      data: {
        description: "Standard VAT",
        rate: 19,
        applicable_rules: "Standard tax rate for driving lessons",
      },
    });

    // Create price list
    const priceList = await testPrisma.priceList.create({
      data: {
        name: `Price List ${Date.now()}`,
      },
    });

    // Create price list item
    await testPrisma.priceListItem.create({
      data: {
        description: "Driving lesson 45min",
        main_class_price: 50,
        price_list_id: priceList.id,
        tax_rate_id: taxRate.id,
        entry_type_id: entryType.id,
        class_id: classRecord.id,
      },
    });

    // Create training hours configuration
    const trainingHours = await testPrisma.trainingHours.create({
      data: {
        mins_per_hour: 45,
        class_id: classRecord.id,
        product_id: entryType.id,
        mandatory_hours: 12,
        type: "PRACTICAL",
      },
    });

    return {
      class: classRecord,
      entryType,
      trainingHours,
    };
  };

  // Helper to create test student with account and login
  const createTestStudentWithAccount = async (
    balance = 500
  ): Promise<{
    student: { id: string; first_name: string; last_name: string };
    account: { id: string; email: string };
    token: string;
    email: string;
  }> => {
    const email = testDataGenerators.email();
    const studentId = generateShortId();

    const student = await testPrisma.student.create({
      data: {
        id: studentId,
        first_name: "Test",
        last_name: "Student",
        email,
        gender: "Male",
        birthday: "1990-01-01",
        telephone: "+49123456789",
        address: "Test Street 1",
        city: "Berlin",
        postcode: "10115",
        balance,
        credit_limit: new Decimal(100),
        classes: {
          connect: { id: testClass.id },
        },
      },
    });

    // Create student role
    const studentRole = await testPrisma.role.create({
      data: {
        name: `student_role_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      },
    });

    // Create permissions for student
    const permissionNames = ["BOOK_LESSONS", "VIEW_OWN_LESSONS", "VIEW_OWN_PROFILE"];
    const permissionIds = await createPermissions(permissionNames);

    // Link permissions to role
    for (const permissionId of permissionIds) {
      await testPrisma.rolePermission.create({
        data: {
          role_id: studentRole.id,
          permission_id: permissionId,
        },
      });
    }

    const account = await testPrisma.account.create({
      data: {
        email,
        password: hashedPassword,
        entity_type: "STUDENT",
        entity_id: student.id,
        email_verified: true,
        is_active: true,
        failed_login_attempts: 0,
      },
    });

    // Assign role to account
    await testPrisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: studentRole.id,
      },
    });

    // Create training progress for this student
    await testPrisma.trainingProgress.create({
      data: {
        mandatory_hours: 12,
        completed_hours: 0,
        student_id: student.id,
        class_id: testClass.id,
        type: "PRACTICAL",
        training_hour_id: testTrainingHours.id,
      },
    });

    // Create token directly (bypass login endpoint)
    const token = await createTokenForAccount({
      id: account.id,
      email: account.email,
      entity_type: "STUDENT",
      entity_id: student.id,
    });

    return { account, student, token, email };
  };

  // Helper to create test instructor with account and login
  const createTestInstructorWithAccount = async (): Promise<{
    instructor: { id: string; first_name: string; last_name: string };
    account: { id: string; email: string };
    token: string;
    email: string;
  }> => {
    const email = testDataGenerators.email();
    const instructorId = generateShortId();

    const instructor = await testPrisma.drivingInstructor.create({
      data: {
        id: instructorId,
        first_name: "Test",
        last_name: "Instructor",
        email,
        gender: "Male",
        birthday: "1985-01-01",
        telephone: "+49987654321",
      },
    });

    // Create instructor role
    const instructorRole = await testPrisma.role.create({
      data: {
        name: `instructor_role_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      },
    });

    // Create permissions for instructor
    const permissionNames = [
      "MANAGE_BOOKINGS",
      "MANAGE_SCHEDULE",
      "VIEW_STUDENTS",
      "VIEW_OWN_LESSONS",
      "MANAGE_AVAILABILITY",
      "CREATE_LESSON_OFFERS",
    ];
    const permissionIds = await createPermissions(permissionNames);

    // Link permissions to role
    for (const permissionId of permissionIds) {
      await testPrisma.rolePermission.create({
        data: {
          role_id: instructorRole.id,
          permission_id: permissionId,
        },
      });
    }

    const account = await testPrisma.account.create({
      data: {
        email,
        password: hashedPassword,
        entity_type: "INSTRUCTOR",
        entity_id: instructor.id,
        email_verified: true,
        is_active: true,
        failed_login_attempts: 0,
      },
    });

    // Assign role to account
    await testPrisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: instructorRole.id,
      },
    });

    // Create token directly (bypass login endpoint)
    const token = await createTokenForAccount({
      id: account.id,
      email: account.email,
      entity_type: "INSTRUCTOR",
      entity_id: instructor.id,
    });

    return { account, instructor, token, email };
  };

  // Helper to create test vehicle and assign to instructor
  const createTestVehicle = async (instructorId: string) => {
    const vehicleId = `VEH-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const vehicle = await testPrisma.vehicle.create({
      data: {
        id: vehicleId,
        name: `Test Vehicle ${Date.now()}`,
        license_plate: `B-FS ${Math.floor(Math.random() * 9000) + 1000}`,
        chassis_no: `WVWZZZ${Date.now()}`,
        transmission: "MANUAL",
        classes: {
          connect: { id: testClass.id },
        },
        driving_instructors: {
          connect: { id: instructorId },
        },
      },
    });

    return vehicle;
  };

  // Helper to create a lesson offer directly in DB
  const createTestLessonOffer = async (
    instructorId: string,
    studentId: string,
    options: {
      startOffset?: number; // hours from now
      durationMinutes?: number;
      price?: number;
      status?: BookingRequestStatus;
      expiresAt?: Date;
    } = {}
  ) => {
    const {
      startOffset = 24,
      durationMinutes = 45,
      price = 50,
      status = "PENDING",
      expiresAt,
    } = options;

    const start = addHours(new Date(), startOffset);
    const end = addMinutes(start, durationMinutes);

    // Calculate default expiry (1 hour before lesson start)
    const defaultExpiry = subHours(start, 1);

    return await testPrisma.bookingRequest.create({
      data: {
        student_id: studentId,
        instructor_id: instructorId,
        class_id: testClass.id,
        product_id: testPriceListEntryType.id,
        lesson_type: "NORMAL",
        requested_start: start,
        requested_end: end,
        status,
        initiated_by: "INSTRUCTOR",
        price: new Decimal(price),
        expires_at: expiresAt || defaultExpiry,
      },
    });
  };

  beforeAll(async () => {
    app = createServer();
    // Connect to test database
    await testPrisma.$connect();
    // Verify database is accessible
    await testPrisma.$queryRaw`SELECT 1`;
    hashedPassword = await bcrypt.hash(testPassword, 10);
  });

  afterAll(async () => {
    try {
      await teardownTestDatabase();
    } catch {
      // Ignore disconnect errors
    }
  });

  beforeEach(async () => {
    // Clean all test data
    await cleanDatabase();

    // Create base fixtures for each test
    const pricing = await createTestClassWithPricing();
    testClass = pricing.class;
    testPriceListEntryType = pricing.entryType;
    testTrainingHours = pricing.trainingHours;
  });

  // =============================================================================
  // CREATE LESSON OFFER (Instructor)
  // =============================================================================

  describe("POST /api/v1/fahrschule/lesson-offers", () => {
    it("should create a lesson offer successfully", async () => {
      const { instructor, token: instructorToken } = await createTestInstructorWithAccount();
      const { student } = await createTestStudentWithAccount();
      const vehicle = await createTestVehicle(instructor.id);

      // Assign instructor to student
      await testPrisma.student.update({
        where: { id: student.id },
        data: {
          driving_instructors: { connect: { id: instructor.id } },
        },
      });

      const startTime = addHours(new Date(), 25); // Tomorrow + 1 hour
      const endTime = addMinutes(startTime, 45);

      const response = await authenticatedRequest(app, instructorToken)
        .post("/api/v1/fahrschule/lesson-offers")
        .send({
          student_id: student.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          lesson_type: "NORMAL",
          requested_start: startTime.toISOString(),
          requested_end: endTime.toISOString(),
          price: 50,
          vehicle_id: vehicle.id,
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.status).toBe("PENDING");
      expect(response.body.data.initiated_by).toBe("INSTRUCTOR");
    });

    it("should require authentication", async () => {
      const response = await request(app).post("/api/v1/fahrschule/lesson-offers").send({
        student_id: "test",
        class_id: testClass.id,
        product_id: testPriceListEntryType.id,
        requested_start: new Date().toISOString(),
        requested_end: new Date().toISOString(),
        price: 50,
      });

      expect(response.status).toBe(401);
    });

    it("should validate required fields", async () => {
      const { token: instructorToken } = await createTestInstructorWithAccount();

      const response = await authenticatedRequest(app, instructorToken)
        .post("/api/v1/fahrschule/lesson-offers")
        .send({
          // Missing required fields
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should require start time at least 1 hour from now", async () => {
      const { instructor, token: instructorToken } = await createTestInstructorWithAccount();
      const { student } = await createTestStudentWithAccount();
      const vehicle = await createTestVehicle(instructor.id);

      // Assign instructor to student
      await testPrisma.student.update({
        where: { id: student.id },
        data: {
          driving_instructors: { connect: { id: instructor.id } },
        },
      });

      const startTime = addMinutes(new Date(), 30); // Only 30 minutes from now
      const endTime = addMinutes(startTime, 45);

      const response = await authenticatedRequest(app, instructorToken)
        .post("/api/v1/fahrschule/lesson-offers")
        .send({
          student_id: student.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          requested_start: startTime.toISOString(),
          requested_end: endTime.toISOString(),
          price: 50,
          vehicle_id: vehicle.id,
        });

      expect(response.status).toBe(400);
    });

    it("should detect instructor time conflict with existing appointment", async () => {
      const { instructor, token: instructorToken } = await createTestInstructorWithAccount();
      const { student } = await createTestStudentWithAccount();
      const { student: student2 } = await createTestStudentWithAccount();
      const vehicle = await createTestVehicle(instructor.id);

      // Assign instructor to student (required for creating offers)
      await testPrisma.student.update({
        where: { id: student.id },
        data: {
          driving_instructors: { connect: { id: instructor.id } },
        },
      });

      // Create existing appointment for instructor
      const startTime = addHours(new Date(), 24);
      const endTime = addMinutes(startTime, 45);

      await testPrisma.trainingAppointment.create({
        data: {
          instructor_id: instructor.id,
          student_id: student2.id,
          class_id: testClass.id,
          start: startTime,
          end: endTime,
          status: "PLANNED",
          type: "NORMAL",
        },
      });

      // Try to create offer at the same time
      const response = await authenticatedRequest(app, instructorToken)
        .post("/api/v1/fahrschule/lesson-offers")
        .send({
          student_id: student.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          requested_start: startTime.toISOString(),
          requested_end: endTime.toISOString(),
          price: 50,
          vehicle_id: vehicle.id,
        });

      expect(response.status).toBe(409);
      expect(response.body.success).toBe(false);
    });

    it("should detect existing pending offer for same time slot", async () => {
      const { instructor, token: instructorToken } = await createTestInstructorWithAccount();
      const { student } = await createTestStudentWithAccount();
      const { student: student2 } = await createTestStudentWithAccount();
      const vehicle = await createTestVehicle(instructor.id);

      // Assign instructor to student (required for creating offers)
      await testPrisma.student.update({
        where: { id: student.id },
        data: {
          driving_instructors: { connect: { id: instructor.id } },
        },
      });

      const startTime = addHours(new Date(), 24);
      const endTime = addMinutes(startTime, 45);

      // Create existing pending offer
      await testPrisma.bookingRequest.create({
        data: {
          instructor_id: instructor.id,
          student_id: student2.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          lesson_type: "NORMAL",
          requested_start: startTime,
          requested_end: endTime,
          status: "PENDING",
          initiated_by: "INSTRUCTOR",
          expires_at: subHours(startTime, 1),
          price: new Decimal(50),
        },
      });

      // Try to create another offer at the same time
      const response = await authenticatedRequest(app, instructorToken)
        .post("/api/v1/fahrschule/lesson-offers")
        .send({
          student_id: student.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          requested_start: startTime.toISOString(),
          requested_end: endTime.toISOString(),
          price: 50,
          vehicle_id: vehicle.id,
        });

      expect(response.status).toBe(409);
    });
  });

  // =============================================================================
  // GET LESSON OFFERS (Student)
  // =============================================================================

  describe("GET /api/v1/fahrschule/lesson-offers", () => {
    it("should return pending lesson offers for student", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      // Create multiple offers
      await createTestLessonOffer(instructor.id, student.id, { startOffset: 24 });
      await createTestLessonOffer(instructor.id, student.id, { startOffset: 48 });

      const response = await authenticatedRequest(app, studentToken).get(
        "/api/v1/fahrschule/lesson-offers"
      );

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.count).toBe(2);
    });

    it("should not return expired offers", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      // Create expired offer
      await createTestLessonOffer(instructor.id, student.id, {
        startOffset: 24,
        expiresAt: subHours(new Date(), 1), // Already expired
      });

      // Create valid offer
      await createTestLessonOffer(instructor.id, student.id, {
        startOffset: 48,
      });

      const response = await authenticatedRequest(app, studentToken).get(
        "/api/v1/fahrschule/lesson-offers"
      );

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
    });

    it("should not return offers from other students", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student: student1, token: student1Token } = await createTestStudentWithAccount();
      const { student: student2 } = await createTestStudentWithAccount();

      // Create offer for student1
      await createTestLessonOffer(instructor.id, student1.id);

      // Create offer for student2
      await createTestLessonOffer(instructor.id, student2.id);

      const response = await authenticatedRequest(app, student1Token).get(
        "/api/v1/fahrschule/lesson-offers"
      );

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].student_id).toBe(student1.id);
    });

    it("should require authentication", async () => {
      const response = await request(app).get("/api/v1/fahrschule/lesson-offers");

      expect(response.status).toBe(401);
    });
  });

  // =============================================================================
  // GET LESSON OFFERS COUNT (Student)
  // =============================================================================

  describe("GET /api/v1/fahrschule/lesson-offers/count", () => {
    it("should return count of pending offers", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      // Create 3 offers
      await createTestLessonOffer(instructor.id, student.id, { startOffset: 24 });
      await createTestLessonOffer(instructor.id, student.id, { startOffset: 48 });
      await createTestLessonOffer(instructor.id, student.id, { startOffset: 72 });

      const response = await authenticatedRequest(app, studentToken).get(
        "/api/v1/fahrschule/lesson-offers/count"
      );

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.count).toBe(3);
    });

    it("should not count expired offers", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      // Create expired offer
      await createTestLessonOffer(instructor.id, student.id, {
        expiresAt: subHours(new Date(), 1),
      });

      // Create valid offers
      await createTestLessonOffer(instructor.id, student.id, { startOffset: 48 });

      const response = await authenticatedRequest(app, studentToken).get(
        "/api/v1/fahrschule/lesson-offers/count"
      );

      expect(response.status).toBe(200);
      expect(response.body.data.count).toBe(1);
    });
  });

  // =============================================================================
  // ACCEPT LESSON OFFER (Student)
  // =============================================================================

  describe("PATCH /api/v1/fahrschule/lesson-offers/:id/accept", () => {
    it("should accept offer and create appointment", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student.id);

      const response = await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/accept`
      );

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("APPROVED");

      // Verify appointment was created
      const appointment = await testPrisma.trainingAppointment.findFirst({
        where: { student_id: student.id },
      });

      expect(appointment).not.toBeNull();
      expect(appointment?.status).toBe("PLANNED");
      expect(appointment?.instructor_id).toBe(instructor.id);
    });

    it("should update booking request status to APPROVED", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student.id);

      await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/accept`
      );

      const updatedOffer = await testPrisma.bookingRequest.findUnique({
        where: { id: offer.id },
      });

      expect(updatedOffer?.status).toBe("APPROVED");
      expect(updatedOffer?.responded_at).not.toBeNull();
    });

    it("should fail for expired offer", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      // Create already expired offer
      const offer = await createTestLessonOffer(instructor.id, student.id, {
        expiresAt: subHours(new Date(), 1),
      });

      const response = await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/accept`
      );

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it("should fail for already accepted offer", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      // Create already accepted offer
      const offer = await createTestLessonOffer(instructor.id, student.id, {
        status: "APPROVED",
      });

      const response = await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/accept`
      );

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it("should fail for offer belonging to another student", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student: student1 } = await createTestStudentWithAccount();
      const { token: student2Token } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student1.id);

      // Student2 tries to accept Student1's offer
      const response = await authenticatedRequest(app, student2Token).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/accept`
      );

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it("should handle concurrent accept attempts correctly", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student.id);

      // Make concurrent accept attempts
      const results = await Promise.allSettled([
        authenticatedRequest(app, studentToken).patch(
          `/api/v1/fahrschule/lesson-offers/${offer.id}/accept`
        ),
        authenticatedRequest(app, studentToken).patch(
          `/api/v1/fahrschule/lesson-offers/${offer.id}/accept`
        ),
        authenticatedRequest(app, studentToken).patch(
          `/api/v1/fahrschule/lesson-offers/${offer.id}/accept`
        ),
      ]);

      // Only one should succeed (status 200), others should fail (404 - already accepted)
      const successCount = results.filter(
        r => r.status === "fulfilled" && (r.value as any).status === 200
      ).length;

      expect(successCount).toBe(1);

      // Verify only one appointment was created
      const appointments = await testPrisma.trainingAppointment.findMany({
        where: { student_id: student.id },
      });

      expect(appointments).toHaveLength(1);
    });
  });

  // =============================================================================
  // DECLINE LESSON OFFER (Student)
  // =============================================================================

  describe("PATCH /api/v1/fahrschule/lesson-offers/:id/decline", () => {
    it("should decline offer successfully", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student.id);

      const response = await authenticatedRequest(app, studentToken)
        .patch(`/api/v1/fahrschule/lesson-offers/${offer.id}/decline`)
        .send({
          reason: "I have other plans",
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("REJECTED");
    });

    it("should decline offer without reason", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student.id);

      const response = await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/decline`
      );

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it("should update booking request status to REJECTED", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student.id);

      await authenticatedRequest(app, studentToken)
        .patch(`/api/v1/fahrschule/lesson-offers/${offer.id}/decline`)
        .send({ reason: "Cannot attend" });

      const updatedOffer = await testPrisma.bookingRequest.findUnique({
        where: { id: offer.id },
      });

      expect(updatedOffer?.status).toBe("REJECTED");
      expect(updatedOffer?.rejection_reason).toContain("Cannot attend");
      expect(updatedOffer?.responded_at).not.toBeNull();
    });

    it("should fail for already declined offer", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      // Create already rejected offer
      const offer = await createTestLessonOffer(instructor.id, student.id, {
        status: "REJECTED",
      });

      const response = await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/decline`
      );

      expect(response.status).toBe(404);
    });

    it("should fail for offer belonging to another student", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student: student1 } = await createTestStudentWithAccount();
      const { token: student2Token } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student1.id);

      const response = await authenticatedRequest(app, student2Token).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/decline`
      );

      expect(response.status).toBe(404);
    });
  });

  // =============================================================================
  // DATABASE STATE VERIFICATION
  // =============================================================================

  describe("Database State Verification", () => {
    it("should not create appointment when declining offer", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student.id);

      await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/decline`
      );

      // Wait for async operations (audit logs, notifications) to complete
      // so they don't interfere with the next test's beforeEach cleanup
      await new Promise(resolve => setTimeout(resolve, 500));

      const appointments = await testPrisma.trainingAppointment.findMany({
        where: { student_id: student.id },
      });

      expect(appointments).toHaveLength(0);
    });

    it("should maintain data integrity after accept flow", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount(500);

      const offer = await createTestLessonOffer(instructor.id, student.id, {
        price: 50,
      });

      const response = await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/accept`
      );

      expect(response.status).toBe(200);

      // Wait for async operations (audit logs, notifications) to complete
      await new Promise(resolve => setTimeout(resolve, 500));

      // Verify booking request
      const bookingRequest = await testPrisma.bookingRequest.findUnique({
        where: { id: offer.id },
      });
      expect(bookingRequest?.status).toBe("APPROVED");

      // Verify appointment
      const appointment = await testPrisma.trainingAppointment.findFirst({
        where: { student_id: student.id },
      });
      expect(appointment).not.toBeNull();
      expect(appointment?.status).toBe("PLANNED");

      // Verify booking request links to appointment
      expect(bookingRequest?.appointment_id).toBe(appointment?.id);
    });

    it("should store correct lesson details in created appointment", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();
      const vehicle = await createTestVehicle(instructor.id);

      const startTime = addHours(new Date(), 24);
      const endTime = addMinutes(startTime, 45);

      const offer = await testPrisma.bookingRequest.create({
        data: {
          student_id: student.id,
          instructor_id: instructor.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          lesson_type: "NORMAL",
          requested_start: startTime,
          requested_end: endTime,
          vehicle_id: vehicle.id,
          price: new Decimal(50),
          status: "PENDING",
          initiated_by: "INSTRUCTOR",
          expires_at: subHours(startTime, 1),
          pickup_location: "Main Station",
          notes: "Student requested morning lesson",
        },
      });

      const response = await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/accept`
      );

      expect(response.status).toBe(200);

      // Wait for async operations (audit logs, notifications) to complete
      await new Promise(resolve => setTimeout(resolve, 500));

      const appointment = await testPrisma.trainingAppointment.findFirst({
        where: { student_id: student.id },
      });

      expect(appointment).not.toBeNull();
      expect(appointment?.instructor_id).toBe(instructor.id);
      expect(appointment?.class_id).toBe(testClass.id);
      expect(appointment?.vehicle_id).toBe(vehicle.id);
      expect(appointment?.product_id).toBe(testPriceListEntryType.id);
      expect(appointment?.notes).toContain("Main Station");
      expect(Number(appointment?.price)).toBe(50);
    });
  });

  // =============================================================================
  // NOTIFICATION VERIFICATION
  // =============================================================================

  describe("Notification Creation", () => {
    it("should create notification when offer is created", async () => {
      const { instructor, token: instructorToken } = await createTestInstructorWithAccount();
      const { student, account: studentAccount } = await createTestStudentWithAccount();
      const vehicle = await createTestVehicle(instructor.id);

      // Assign instructor to student
      await testPrisma.student.update({
        where: { id: student.id },
        data: {
          driving_instructors: { connect: { id: instructor.id } },
        },
      });

      const startTime = addHours(new Date(), 25);
      const endTime = addMinutes(startTime, 45);

      await authenticatedRequest(app, instructorToken)
        .post("/api/v1/fahrschule/lesson-offers")
        .send({
          student_id: student.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          lesson_type: "NORMAL",
          requested_start: startTime.toISOString(),
          requested_end: endTime.toISOString(),
          price: 50,
          vehicle_id: vehicle.id,
        });

      // Wait a bit for async notification creation
      await new Promise(resolve => setTimeout(resolve, 500));

      // Check for notification in database
      // The notification uses type: APPOINTMENT (from NotificationType enum)
      // and title: "Neues Fahrstundenangebot"
      const notification = await testPrisma.notification.findFirst({
        where: {
          account_id: studentAccount.id,
          type: "APPOINTMENT",
          title: "Neues Fahrstundenangebot",
        },
      });

      expect(notification).not.toBeNull();
    });

    it("should create notification when offer is accepted", async () => {
      const { instructor, account: instructorAccount } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student.id);

      await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/accept`
      );

      // Wait a bit for async notification creation
      await new Promise(resolve => setTimeout(resolve, 500));

      // The notification uses type: SUCCESS (from NotificationType enum)
      // and title: "Angebot angenommen"
      const notification = await testPrisma.notification.findFirst({
        where: {
          account_id: instructorAccount.id,
          type: "SUCCESS",
          title: "Angebot angenommen",
        },
      });

      expect(notification).not.toBeNull();
    });

    it("should create notification when offer is declined", async () => {
      const { instructor, account: instructorAccount } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student.id);

      await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/decline`
      );

      // Wait a bit for async notification creation
      await new Promise(resolve => setTimeout(resolve, 500));

      // The notification uses type: INFO (from NotificationType enum)
      // and title: "Angebot abgelehnt"
      const notification = await testPrisma.notification.findFirst({
        where: {
          account_id: instructorAccount.id,
          type: "INFO",
          title: "Angebot abgelehnt",
        },
      });

      expect(notification).not.toBeNull();
    });
  });

  // =============================================================================
  // OFFER EXPIRATION HANDLING
  // =============================================================================

  describe("Offer Expiration", () => {
    it("should set expiry to 1 hour before lesson start", async () => {
      const { instructor, token: instructorToken } = await createTestInstructorWithAccount();
      const { student } = await createTestStudentWithAccount();
      const vehicle = await createTestVehicle(instructor.id);

      // Assign instructor to student (required for creating offers)
      await testPrisma.student.update({
        where: { id: student.id },
        data: {
          driving_instructors: { connect: { id: instructor.id } },
        },
      });

      const startTime = addHours(new Date(), 25);
      const endTime = addMinutes(startTime, 45);

      const response = await authenticatedRequest(app, instructorToken)
        .post("/api/v1/fahrschule/lesson-offers")
        .send({
          student_id: student.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          requested_start: startTime.toISOString(),
          requested_end: endTime.toISOString(),
          price: 50,
          vehicle_id: vehicle.id,
        });

      expect(response.status).toBe(201);

      const offer = await testPrisma.bookingRequest.findUnique({
        where: { id: response.body.data.id },
      });

      const expiresAt = new Date(offer!.expires_at!);
      const expectedExpiry = subHours(startTime, 1);

      // Allow 1 minute tolerance for test execution time
      const timeDiff = Math.abs(expiresAt.getTime() - expectedExpiry.getTime());
      expect(timeDiff).toBeLessThan(60000); // Less than 1 minute difference
    });

    it("should filter out expired offers from list", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      // Create 1 expired and 2 valid offers
      await createTestLessonOffer(instructor.id, student.id, {
        startOffset: 24,
        expiresAt: subHours(new Date(), 1), // Expired
      });

      await createTestLessonOffer(instructor.id, student.id, { startOffset: 48 });
      await createTestLessonOffer(instructor.id, student.id, { startOffset: 72 });

      const response = await authenticatedRequest(app, studentToken).get(
        "/api/v1/fahrschule/lesson-offers"
      );

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(2); // Only non-expired
    });
  });

  // =============================================================================
  // AUTHORIZATION AND PERMISSION CHECKS
  // =============================================================================

  describe("Authorization and Permissions", () => {
    it("should reject student creating lesson offer", async () => {
      const { token: studentToken, student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle(instructor.id);

      const startTime = addHours(new Date(), 25);
      const endTime = addMinutes(startTime, 45);

      const response = await authenticatedRequest(app, studentToken)
        .post("/api/v1/fahrschule/lesson-offers")
        .send({
          student_id: student.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          requested_start: startTime.toISOString(),
          requested_end: endTime.toISOString(),
          price: 50,
          vehicle_id: vehicle.id,
        });

      // Students should not be able to create lesson offers successfully.
      // The controller uses the authenticated account's entity_id as instructor_id,
      // so when a student calls this, their student ID gets used as instructor_id,
      // which will fail (e.g., FK constraint or validation error).
      expect(response.status).not.toBe(201);
      expect(response.body.success).not.toBe(true);
    });

    it("should reject instructor accepting their own offer", async () => {
      const { instructor, token: instructorToken } = await createTestInstructorWithAccount();
      const { student } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student.id);

      const response = await authenticatedRequest(app, instructorToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/accept`
      );

      // Should fail because the controller uses the instructor's entity_id as studentId,
      // so the offer lookup (student_id: instructorId) won't find the offer -> 404
      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it("should reject instructor declining their own offer", async () => {
      const { instructor, token: instructorToken } = await createTestInstructorWithAccount();
      const { student } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student.id);

      const response = await authenticatedRequest(app, instructorToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/decline`
      );

      // Should fail because the controller uses the instructor's entity_id as studentId,
      // so the offer lookup (student_id: instructorId) won't find the offer -> 404
      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  // =============================================================================
  // EDGE CASES
  // =============================================================================

  describe("Edge Cases", () => {
    it("should handle non-existent offer ID", async () => {
      const { token: studentToken } = await createTestStudentWithAccount();

      const response = await authenticatedRequest(app, studentToken).patch(
        "/api/v1/fahrschule/lesson-offers/non-existent-id/accept"
      );

      expect(response.status).toBe(404);
    });

    it("should handle offer for non-INSTRUCTOR initiated booking request", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      // Create a student-initiated booking request
      const bookingRequest = await testPrisma.bookingRequest.create({
        data: {
          student_id: student.id,
          instructor_id: instructor.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          lesson_type: "NORMAL",
          requested_start: addHours(new Date(), 24),
          requested_end: addHours(new Date(), 25),
          status: "PENDING",
          initiated_by: "STUDENT", // Not instructor
          price: new Decimal(50),
          expires_at: addHours(new Date(), 48),
        },
      });

      // Try to use lesson-offer accept endpoint on student-initiated request
      const response = await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${bookingRequest.id}/accept`
      );

      // Should fail because this is not an instructor-initiated offer
      expect(response.status).toBe(404);
    });

    it("should handle multiple offers from different instructors", async () => {
      const { instructor: instructor1 } = await createTestInstructorWithAccount();
      const { instructor: instructor2 } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      // Create offers from both instructors
      const offer1 = await createTestLessonOffer(instructor1.id, student.id, {
        startOffset: 24,
      });
      const offer2 = await createTestLessonOffer(instructor2.id, student.id, {
        startOffset: 48,
      });

      // Student can see both offers
      const listResponse = await authenticatedRequest(app, studentToken).get(
        "/api/v1/fahrschule/lesson-offers"
      );

      expect(listResponse.body.data).toHaveLength(2);

      // Accept first offer
      const acceptResponse = await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer1.id}/accept`
      );

      expect(acceptResponse.status).toBe(200);

      // Second offer should still be available (different time slot)
      const listResponse2 = await authenticatedRequest(app, studentToken).get(
        "/api/v1/fahrschule/lesson-offers"
      );

      expect(listResponse2.body.data).toHaveLength(1);
      expect(listResponse2.body.data[0].id).toBe(offer2.id);
    });

    it("should handle cancelled appointment after offer acceptance", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const { student, token: studentToken } = await createTestStudentWithAccount();

      const offer = await createTestLessonOffer(instructor.id, student.id);

      // Accept the offer
      await authenticatedRequest(app, studentToken).patch(
        `/api/v1/fahrschule/lesson-offers/${offer.id}/accept`
      );

      // Get the created appointment
      const appointment = await testPrisma.trainingAppointment.findFirst({
        where: { student_id: student.id },
      });

      // Cancel the appointment
      await testPrisma.trainingAppointment.update({
        where: { id: appointment!.id },
        data: { status: "CANCELLED" },
      });

      // Verify booking request is still approved (cancellation is separate)
      const bookingRequest = await testPrisma.bookingRequest.findUnique({
        where: { id: offer.id },
      });

      expect(bookingRequest?.status).toBe("APPROVED");
    });
  });
});
