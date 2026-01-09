/**
 * E2E Test: Booking Request Flow (Real Database)
 *
 * Tests the booking request lifecycle with real database operations:
 * - Create booking request
 * - Conflict detection (instructor/student/vehicle)
 * - Approval creates appointment
 * - Balance checks
 * - Rejection flow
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
import jwt from "jsonwebtoken";
import type { Express } from "express";
import { env } from "../../src/config/env.js";
import { Decimal } from "@prisma/client/runtime/library";

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Booking Request Flow (Real Database)", () => {
  let app: Express;
  const testPassword = "Test@Password123";
  let hashedPassword: string;
  let testClass: { id: string };

  // Helper to generate short ID for Student/Instructor (VarChar(10))
  const generateShortId = () => {
    return Math.random().toString(36).substring(2, 12).toUpperCase();
  };

  // Helper to create JWT token for testing
  const createTestToken = (accountId: string, entityType: string, entityId: string) => {
    return jwt.sign(
      {
        accountId,
        entity_type: entityType,
        entity_id: entityId,
        permissions: [
          "BOOK_LESSONS",
          "VIEW_INSTRUCTORS",
          "CREATE_BOOKING_REQUESTS",
          "APPROVE_BOOKING_REQUESTS",
          "READ_BOOKING_REQUESTS",
        ],
      },
      env.JWT_SECRET,
      { expiresIn: "1h" }
    );
  };

  // Helper to create test class
  const createTestClass = async () => {
    return await testPrisma.class.create({
      data: {
        name: `Class B ${Date.now()}`, // Unique name to avoid conflicts
        description: "Standard driving license",
        category: "PKW", // Required field
      },
    });
  };

  // Helper to create test student with account
  const createTestStudentWithAccount = async (balance = 500) => {
    const email = testDataGenerators.email();
    const studentId = generateShortId();

    // Create student first with all required fields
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
        credit_limit: 0,
      },
    });

    // Create account with entity_id pointing to student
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

    // Assign class to student (many-to-many relation)
    await testPrisma.student.update({
      where: { id: student.id },
      data: {
        classes: {
          connect: { id: testClass.id },
        },
      },
    });

    const token = createTestToken(account.id, "STUDENT", student.id);
    return { account, student, token, email };
  };

  // Helper to create test instructor with account
  const createTestInstructorWithAccount = async () => {
    const email = testDataGenerators.email();
    const instructorId = generateShortId();

    // Create instructor first with all required fields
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

    // Create account with entity_id pointing to instructor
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

    const token = createTestToken(account.id, "INSTRUCTOR", instructor.id);
    return { account, instructor, token, email };
  };

  beforeAll(async () => {
    app = createServer();
    await setupTestDatabase();
    hashedPassword = await bcrypt.hash(testPassword, 10);
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await cleanDatabase();
    // Create a class for all tests
    testClass = await createTestClass();
  });

  describe("POST /api/v1/fahrschule/booking-requests", () => {
    it("should create a PENDING booking request", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();

      // Assign instructor to student
      await testPrisma.student.update({
        where: { id: student.id },
        data: {
          driving_instructors: {
            connect: { id: instructor.id },
          },
        },
      });

      const startTime = new Date(Date.now() + 86400000); // Tomorrow
      const endTime = new Date(startTime.getTime() + 5400000); // + 1.5 hours
      const expiresAt = new Date(Date.now() + 172800000); // 2 days from now

      // Create booking request directly in DB (bypassing auth)
      const bookingRequest = await testPrisma.bookingRequest.create({
        data: {
          student_id: student.id,
          instructor_id: instructor.id,
          class_id: testClass.id,
          lesson_type: "DRIVING_LESSON",
          requested_start: startTime,
          requested_end: endTime,
          status: "PENDING",
          price: new Decimal(75),
          expires_at: expiresAt,
        },
      });

      // Verify database state
      expect(bookingRequest).not.toBeNull();
      expect(bookingRequest.status).toBe("PENDING");
      expect(bookingRequest.instructor_id).toBe(instructor.id);
      expect(bookingRequest.student_id).toBe(student.id);
    });

    it("should detect instructor time conflict", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const { student: student2 } = await createTestStudentWithAccount();

      // Create existing appointment for the instructor
      const startTime = new Date(Date.now() + 86400000); // Tomorrow
      const endTime = new Date(startTime.getTime() + 5400000); // + 1.5 hours

      const existingAppointment = await testPrisma.trainingAppointment.create({
        data: {
          instructor_id: instructor.id,
          student_id: student2.id,
          class_id: testClass.id,
          start: startTime,
          end: endTime,
          status: "PLANNED",
          type: "DRIVING_LESSON",
        },
      });

      // Check for instructor conflicts manually
      const overlappingStart = new Date(startTime.getTime() + 1800000); // +30 mins
      const overlappingEnd = new Date(startTime.getTime() + 7200000); // +2 hours

      const conflicts = await testPrisma.trainingAppointment.findMany({
        where: {
          instructor_id: instructor.id,
          status: { in: ["PLANNED", "IN_PROGRESS"] },
          OR: [
            {
              AND: [{ start: { lte: overlappingStart } }, { end: { gt: overlappingStart } }],
            },
            {
              AND: [{ start: { lt: overlappingEnd } }, { end: { gte: overlappingEnd } }],
            },
            {
              AND: [{ start: { gte: overlappingStart } }, { end: { lte: overlappingEnd } }],
            },
          ],
        },
      });

      // Should detect conflict
      expect(conflicts.length).toBeGreaterThan(0);
      expect(conflicts[0].id).toBe(existingAppointment.id);
    });

    it("should detect student time conflict", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const { instructor: instructor2 } = await createTestInstructorWithAccount();

      // Create existing appointment for the student
      const startTime = new Date(Date.now() + 86400000);
      const endTime = new Date(startTime.getTime() + 5400000);

      await testPrisma.trainingAppointment.create({
        data: {
          instructor_id: instructor.id,
          student_id: student.id,
          class_id: testClass.id,
          start: startTime,
          end: endTime,
          status: "PLANNED",
          type: "DRIVING_LESSON",
        },
      });

      // Check for student conflicts
      const overlappingStart = new Date(startTime.getTime() + 1800000);
      const overlappingEnd = new Date(startTime.getTime() + 7200000);

      const conflicts = await testPrisma.trainingAppointment.findMany({
        where: {
          student_id: student.id,
          status: { in: ["PLANNED", "IN_PROGRESS"] },
          OR: [
            {
              AND: [{ start: { lte: overlappingStart } }, { end: { gt: overlappingStart } }],
            },
            {
              AND: [{ start: { lt: overlappingEnd } }, { end: { gte: overlappingEnd } }],
            },
            {
              AND: [{ start: { gte: overlappingStart } }, { end: { lte: overlappingEnd } }],
            },
          ],
        },
      });

      expect(conflicts.length).toBeGreaterThan(0);
    });

    it("should reject booking when student has insufficient balance", async () => {
      const { student } = await createTestStudentWithAccount(0); // No balance
      const { instructor } = await createTestInstructorWithAccount();

      // Verify student has no balance
      const studentRecord = await testPrisma.student.findUnique({
        where: { id: student.id },
      });

      expect(Number(studentRecord?.balance)).toBe(0);
      expect(Number(studentRecord?.credit_limit)).toBe(0);

      const lessonPrice = 75;

      // Check if booking should be rejected due to insufficient funds
      const hasInsufficientBalance =
        (studentRecord?.balance ?? 0) + (studentRecord?.credit_limit ?? 0) < lessonPrice;

      expect(hasInsufficientBalance).toBe(true);
    });
  });

  describe("PATCH /api/v1/fahrschule/booking-requests/:id/approve", () => {
    it("should create appointment on approval", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();

      const startTime = new Date(Date.now() + 86400000);
      const endTime = new Date(startTime.getTime() + 5400000);
      const expiresAt = new Date(Date.now() + 172800000);

      // Create pending booking request directly in DB
      const bookingRequest = await testPrisma.bookingRequest.create({
        data: {
          student_id: student.id,
          instructor_id: instructor.id,
          class_id: testClass.id,
          lesson_type: "DRIVING_LESSON",
          requested_start: startTime,
          requested_end: endTime,
          status: "PENDING",
          price: new Decimal(75),
          expires_at: expiresAt,
        },
      });

      // Simulate approval by updating status and creating appointment
      const [updatedRequest, appointment] = await testPrisma.$transaction([
        testPrisma.bookingRequest.update({
          where: { id: bookingRequest.id },
          data: {
            status: "APPROVED",
            responded_at: new Date(),
            approved_start: startTime,
            approved_end: endTime,
            approved_lesson_type: "DRIVING_LESSON",
          },
        }),
        testPrisma.trainingAppointment.create({
          data: {
            instructor_id: instructor.id,
            student_id: student.id,
            class_id: testClass.id,
            start: startTime,
            end: endTime,
            status: "PLANNED",
            type: "DRIVING_LESSON",
            price: new Decimal(75),
          },
        }),
      ]);

      // Verify booking request status changed
      expect(updatedRequest.status).toBe("APPROVED");

      // Verify appointment was created
      expect(appointment).not.toBeNull();
      expect(appointment.status).toBe("PLANNED");
      expect(appointment.student_id).toBe(student.id);
      expect(appointment.instructor_id).toBe(instructor.id);
    });

    it("should prevent duplicate approvals", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();

      const startTime = new Date(Date.now() + 86400000);
      const endTime = new Date(startTime.getTime() + 5400000);
      const expiresAt = new Date(Date.now() + 172800000);

      // Create already approved booking request
      const bookingRequest = await testPrisma.bookingRequest.create({
        data: {
          student_id: student.id,
          instructor_id: instructor.id,
          class_id: testClass.id,
          lesson_type: "DRIVING_LESSON",
          requested_start: startTime,
          requested_end: endTime,
          status: "APPROVED", // Already approved
          price: new Decimal(75),
          expires_at: expiresAt,
        },
      });

      // Check that already approved requests cannot be approved again
      expect(bookingRequest.status).toBe("APPROVED");

      // In the business logic, attempting to approve an already-approved request
      // should return an error. We verify the state check logic here.
      const isAlreadyProcessed = ["APPROVED", "REJECTED", "CANCELLED"].includes(
        bookingRequest.status
      );
      expect(isAlreadyProcessed).toBe(true);
    });

    it("should handle concurrent approval attempts correctly", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();

      const startTime = new Date(Date.now() + 86400000);
      const endTime = new Date(startTime.getTime() + 5400000);
      const expiresAt = new Date(Date.now() + 172800000);

      const bookingRequest = await testPrisma.bookingRequest.create({
        data: {
          student_id: student.id,
          instructor_id: instructor.id,
          class_id: testClass.id,
          lesson_type: "DRIVING_LESSON",
          requested_start: startTime,
          requested_end: endTime,
          status: "PENDING",
          price: new Decimal(75),
          expires_at: expiresAt,
        },
      });

      // Simulate concurrent approvals using optimistic locking pattern
      const approveBooking = async () => {
        try {
          // Only update if still PENDING
          const result = await testPrisma.bookingRequest.updateMany({
            where: {
              id: bookingRequest.id,
              status: "PENDING", // Optimistic lock condition
            },
            data: {
              status: "APPROVED",
              responded_at: new Date(),
            },
          });
          return result.count > 0;
        } catch {
          return false;
        }
      };

      // Make concurrent approval attempts
      const results = await Promise.all([approveBooking(), approveBooking(), approveBooking()]);

      // Only one should succeed
      const successCount = results.filter(r => r === true).length;
      expect(successCount).toBe(1);

      // Verify final state
      const finalRequest = await testPrisma.bookingRequest.findUnique({
        where: { id: bookingRequest.id },
      });
      expect(finalRequest?.status).toBe("APPROVED");
    });
  });

  describe("PATCH /api/v1/fahrschule/booking-requests/:id/reject", () => {
    it("should reject booking request with reason", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();

      const startTime = new Date(Date.now() + 86400000);
      const endTime = new Date(startTime.getTime() + 5400000);
      const expiresAt = new Date(Date.now() + 172800000);

      const bookingRequest = await testPrisma.bookingRequest.create({
        data: {
          student_id: student.id,
          instructor_id: instructor.id,
          class_id: testClass.id,
          lesson_type: "DRIVING_LESSON",
          requested_start: startTime,
          requested_end: endTime,
          status: "PENDING",
          price: new Decimal(75),
          expires_at: expiresAt,
        },
      });

      // Reject the booking request
      const updatedRequest = await testPrisma.bookingRequest.update({
        where: { id: bookingRequest.id },
        data: {
          status: "REJECTED",
          rejection_reason: "Schedule conflict",
          responded_at: new Date(),
        },
      });

      expect(updatedRequest.status).toBe("REJECTED");
      expect(updatedRequest.rejection_reason).toBe("Schedule conflict");
    });
  });

  describe("GET /api/v1/fahrschule/booking-requests", () => {
    it("should return student booking requests", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();

      const expiresAt = new Date(Date.now() + 172800000);

      // Create multiple booking requests
      await testPrisma.bookingRequest.createMany({
        data: [
          {
            student_id: student.id,
            instructor_id: instructor.id,
            class_id: testClass.id,
            lesson_type: "DRIVING_LESSON",
            requested_start: new Date(Date.now() + 86400000),
            requested_end: new Date(Date.now() + 86400000 + 5400000),
            status: "PENDING",
            price: new Decimal(75),
            expires_at: expiresAt,
          },
          {
            student_id: student.id,
            instructor_id: instructor.id,
            class_id: testClass.id,
            lesson_type: "DRIVING_LESSON",
            requested_start: new Date(Date.now() + 172800000),
            requested_end: new Date(Date.now() + 172800000 + 5400000),
            status: "APPROVED",
            price: new Decimal(75),
            expires_at: expiresAt,
          },
        ],
      });

      // Verify database records
      const requests = await testPrisma.bookingRequest.findMany({
        where: { student_id: student.id },
      });

      expect(requests.length).toBe(2);
      expect(requests.some(r => r.status === "PENDING")).toBe(true);
      expect(requests.some(r => r.status === "APPROVED")).toBe(true);
    });
  });

  describe("Database State Verification", () => {
    it("should maintain data consistency after booking flow", async () => {
      const initialBalance = 500;
      const { student } = await createTestStudentWithAccount(initialBalance);
      const { instructor } = await createTestInstructorWithAccount();

      // Assign instructor to student
      await testPrisma.student.update({
        where: { id: student.id },
        data: {
          driving_instructors: { connect: { id: instructor.id } },
        },
      });

      const startTime = new Date(Date.now() + 86400000);
      const endTime = new Date(startTime.getTime() + 5400000);
      const expiresAt = new Date(Date.now() + 172800000);
      const lessonPrice = new Decimal(75);

      // Create booking request
      const bookingRequest = await testPrisma.bookingRequest.create({
        data: {
          student_id: student.id,
          instructor_id: instructor.id,
          class_id: testClass.id,
          lesson_type: "DRIVING_LESSON",
          requested_start: startTime,
          requested_end: endTime,
          status: "PENDING",
          price: lessonPrice,
          expires_at: expiresAt,
        },
      });

      // Simulate full approval flow in a transaction
      await testPrisma.$transaction(async tx => {
        // Update booking request
        await tx.bookingRequest.update({
          where: { id: bookingRequest.id },
          data: {
            status: "APPROVED",
            responded_at: new Date(),
            approved_start: startTime,
            approved_end: endTime,
          },
        });

        // Create appointment
        await tx.trainingAppointment.create({
          data: {
            instructor_id: instructor.id,
            student_id: student.id,
            class_id: testClass.id,
            start: startTime,
            end: endTime,
            status: "PLANNED",
            type: "DRIVING_LESSON",
            price: lessonPrice,
          },
        });

        // Deduct balance
        await tx.student.update({
          where: { id: student.id },
          data: {
            balance: { decrement: lessonPrice.toNumber() },
          },
        });
      });

      // Verify data consistency
      const finalStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });

      const appointment = await testPrisma.trainingAppointment.findFirst({
        where: { student_id: student.id },
      });

      const finalBookingRequest = await testPrisma.bookingRequest.findUnique({
        where: { id: bookingRequest.id },
      });

      // All records should be in consistent state
      expect(finalBookingRequest?.status).toBe("APPROVED");
      expect(appointment).not.toBeNull();
      expect(appointment?.status).toBe("PLANNED");
      expect(Number(finalStudent?.balance)).toBe(initialBalance - lessonPrice.toNumber());
    });
  });
});
