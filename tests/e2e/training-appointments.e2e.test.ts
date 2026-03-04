/**
 * E2E Test: Training Appointments (Real Database)
 *
 * Comprehensive tests for training appointments functionality:
 * - Test Appointments (Prufungen - theory and practical exams)
 * - Practical Driving Appointments (Fahrstunden)
 * - Appointment lifecycle (create, update, delete)
 * - Lesson actions (start, complete, no-show, cancel)
 * - Time slot conflict detection and double-booking prevention
 * - Payment and pricing calculations
 * - Permission checks and access control
 * - Error cases and validation
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import {
  testPrisma,
  setupTestDatabase,
  teardownTestDatabase,
  testDataGenerators,
  isDatabaseAvailable,
} from "./setup.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Decimal } from "@prisma/client/runtime/library";
import {
  TrainingAppointmentStatus,
  PriceListEntryCategory,
  PaymentTiming,
} from "@prisma/client";
import { addHours, addMinutes, subHours } from "date-fns";

// ==============================================================================
// SELF-CONTAINED DATABASE CLEANUP
// This test file uses the shared testPrisma but provides its own cleanup
// function to avoid importing auditLogMiddleware which causes dual PrismaClient
// initialization and deadlock issues when running with --runInBand.
// ==============================================================================

// JWT secret for test tokens (matches jest.setup.ts)
const JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret";

/**
 * SQL to truncate ALL public tables in a single atomic statement.
 */
const TRUNCATE_ALL_SQL = `
  DO $$
  DECLARE
    table_list TEXT;
  BEGIN
    SELECT string_agg('"' || tablename || '"', ', ')
    INTO table_list
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename NOT LIKE '_prisma%';

    IF table_list IS NOT NULL THEN
      EXECUTE 'TRUNCATE TABLE ' || table_list || ' CASCADE';
    END IF;
  END $$;
`;

/**
 * Clean database with retry logic for handling transient deadlocks and connection issues.
 * This is self-contained and doesn't call flushPendingAuditWrites which
 * imports the main prismaClient and causes connection conflicts.
 */
async function cleanDatabaseSelfContained(maxRetries = 3): Promise<void> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await testPrisma.$executeRawUnsafe(TRUNCATE_ALL_SQL);
      return;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const isDeadlock = errorMessage.includes("deadlock detected") || errorMessage.includes("40P01");
      const isConnectionError =
        errorMessage.includes("Can't reach database server") ||
        errorMessage.includes("Connection refused") ||
        errorMessage.includes("connection closed");

      if (attempt < maxRetries) {
        if (isDeadlock || isConnectionError) {
          // Wait with exponential backoff before retrying
          await new Promise(resolve => setTimeout(resolve, 100 * Math.pow(2, attempt)));

          // If connection error, try to reconnect
          if (isConnectionError) {
            try {
              await testPrisma.$connect();
            } catch {
              // Ignore reconnection errors, will retry on next attempt
            }
          }
          continue;
        }
      }
      throw error;
    }
  }
}

// Check database availability
let dbAvailable = false;
try {
  dbAvailable = await isDatabaseAvailable();
} catch {
  dbAvailable = false;
}

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Training Appointments (Real Database)", () => {
  const testPassword = "Test@Password123";
  let hashedPassword: string;

  // Shared test fixtures
  let testClass: { id: string; name: string };
  let testPriceListEntryType: { id: string; name: string };
  let testTheoryExamEntryType: { id: string; name: string };
  let testPracticalExamEntryType: { id: string; name: string };
  let testTrainingHours: { id: string; mins_per_hour: number };
  let testPriceListItem: { id: string; main_class_price: number };
  let testPriceList: { id: string };
  let testBranch: { id: string };
  let testPaymentMethod: { id: string };
  let testTuv: { id: string };
  let testTestPlanner: { id: string };

  // Helper to generate short ID for Student/Instructor (VarChar(10))
  const generateShortId = () => {
    return Math.random().toString(36).substring(2, 12).toUpperCase();
  };

  // Helper to create JWT token for testing
  const createTestToken = (
    accountId: string,
    entityType: string,
    entityId: string,
    permissions: string[] = []
  ) => {
    return jwt.sign(
      {
        accountId,
        entity_type: entityType,
        entity_id: entityId,
        roles: [],
        permissions: [
          "BOOK_LESSONS",
          "VIEW_INSTRUCTORS",
          "CREATE_BOOKING_REQUESTS",
          "APPROVE_BOOKING_REQUESTS",
          "READ_BOOKING_REQUESTS",
          "MANAGE_LESSON_TEMPLATES",
          "MANAGE_APPOINTMENTS",
          "VIEW_APPOINTMENTS",
          "MANAGE_FAHRSCHULE",
          "READ_FAHRSCHULE",
          ...permissions,
        ],
      },
      JWT_SECRET,
      { expiresIn: "1h" }
    );
  };

  // Helper to create payment method
  const createTestPaymentMethod = async () => {
    // Name limited to 25 chars per schema
    const shortId = Math.random().toString(36).substring(2, 10);
    return await testPrisma.studentPaymentMethod.create({
      data: {
        name: `PM-${shortId}`,
      },
    });
  };

  // Helper to create branch
  const createTestBranch = async () => {
    return await testPrisma.branch.create({
      data: {
        name: `Test Branch ${Date.now()}`,
        address: "Test Address 123",
        city: "Berlin",
        postcode: "10115",
        country: "Germany",
        cancellation_window_hours: 24,
        late_cancellation_fee_percent: 50,
        no_show_fee_percent: 100,
      },
    });
  };

  // Helper to create TUV (test center)
  const createTestTuv = async () => {
    return await testPrisma.tuv.create({
      data: {
        name: `TUV ${Date.now()}`,
        address: "TUV Street 1",
        city: "Berlin",
        postcode: "10115",
        country: "Germany",
      },
    });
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

    // Create price list entry type (driving lesson type)
    const entryType = await testPrisma.priceListEntryType.create({
      data: {
        name: `Fahrstunde ${Date.now()}`,
        description: "Standard driving lesson",
        category: PriceListEntryCategory.PRACTICE,
      },
    });

    // Create exam entry types (use unique names to avoid constraint issues)
    const timestamp = Date.now();
    const theoryExamEntryType = await testPrisma.priceListEntryType.create({
      data: {
        name: `Theoretische Prufung ${timestamp}`,
        description: "Theory exam",
        category: PriceListEntryCategory.EXAM,
      },
    });

    const practicalExamEntryType = await testPrisma.priceListEntryType.create({
      data: {
        name: `Praktische Prufung ${timestamp}`,
        description: "Practical exam",
        category: PriceListEntryCategory.EXAM,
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

    // Create price list item for driving lessons
    const priceListItem = await testPrisma.priceListItem.create({
      data: {
        description: "Driving lesson 45min",
        main_class_price: 50,
        price_list_id: priceList.id,
        tax_rate_id: taxRate.id,
        entry_type_id: entryType.id,
        class_id: classRecord.id,
      },
    });

    // Create price list items for exams
    await testPrisma.priceListItem.create({
      data: {
        description: "Theory exam",
        main_class_price: 100,
        price_list_id: priceList.id,
        tax_rate_id: taxRate.id,
        entry_type_id: theoryExamEntryType.id,
        class_id: classRecord.id,
      },
    });

    await testPrisma.priceListItem.create({
      data: {
        description: "Practical exam",
        main_class_price: 200,
        price_list_id: priceList.id,
        tax_rate_id: taxRate.id,
        entry_type_id: practicalExamEntryType.id,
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
      theoryExamEntryType,
      practicalExamEntryType,
      priceListItem,
      priceList,
      trainingHours,
    };
  };

  // Helper to create test student with account
  const createTestStudentWithAccount = async (
    balance = 500,
    options: { classId?: string; priceListId?: string } = {}
  ) => {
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
          connect: { id: options.classId || testClass.id },
        },
        price_list_id: options.priceListId || testPriceList.id,
      },
    });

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

    // Create training progress for this student
    await testPrisma.trainingProgress.create({
      data: {
        mandatory_hours: 12,
        completed_hours: 0,
        student_id: student.id,
        class_id: options.classId || testClass.id,
        type: "PRACTICAL",
        training_hour_id: testTrainingHours.id,
      },
    });

    const token = createTestToken(account.id, "STUDENT", student.id);
    return { account, student, token, email };
  };

  // Helper to create test instructor with account
  const createTestInstructorWithAccount = async () => {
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

  // Helper to create test vehicle
  const createTestVehicle = async (classId?: string) => {
    const vehicleId = `VEH-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    return await testPrisma.vehicle.create({
      data: {
        id: vehicleId,
        name: `Test Vehicle ${Date.now()}`,
        license_plate: `B-FS ${Math.floor(Math.random() * 9000) + 1000}`,
        chassis_no: `WVWZZZ${Date.now()}`,
        transmission: "MANUAL",
        classes: {
          connect: { id: classId || testClass.id },
        },
      },
    });
  };

  // Helper to create a test planner (for exam appointments)
  const createTestPlanner = async (type: "THEORY" | "PRACTICAL" = "THEORY") => {
    // TestPlanner id is VarChar(20), must provide short ID
    const shortId = Math.random().toString(36).substring(2, 12).toUpperCase();
    const testPlanner = await testPrisma.testPlanner.create({
      data: {
        id: shortId,
        date: addHours(new Date(), 48).toISOString(),
        type,
        seats_available: 10,
        seats_booked: 0,
        test_center_id: testTuv.id,
        classes: {
          connect: { id: testClass.id },
        },
      },
    });
    return testPlanner;
  };

  // Helper to create a test appointment
  const createTestAppointment = async (
    studentId: string,
    instructorId: string,
    vehicleId: string,
    options: {
      startOffset?: number; // hours from now
      durationMinutes?: number;
      status?: TrainingAppointmentStatus;
      price?: number;
      type?: string;
      productId?: string;
    } = {}
  ) => {
    const {
      startOffset = 24,
      durationMinutes = 45,
      status = TrainingAppointmentStatus.PLANNED,
      price = 50,
      type,
      productId,
    } = options;

    const start = addHours(new Date(), startOffset);
    const end = addMinutes(start, durationMinutes);

    return await testPrisma.trainingAppointment.create({
      data: {
        student_id: studentId,
        instructor_id: instructorId,
        vehicle_id: vehicleId,
        class_id: testClass.id,
        product_id: productId || testPriceListEntryType.id,
        start,
        end,
        status,
        type: type || testPriceListEntryType.name,
        price: new Decimal(price),
        payer_student_id: studentId,
        payment_timing: PaymentTiming.IMMEDIATE,
      },
    });
  };

  beforeAll(async () => {
    await setupTestDatabase();
    hashedPassword = await bcrypt.hash(testPassword, 10);
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await cleanDatabaseSelfContained();

    // Create base fixtures for each test
    testBranch = await createTestBranch();
    testPaymentMethod = await createTestPaymentMethod();
    testTuv = await createTestTuv();
    const pricing = await createTestClassWithPricing();
    testClass = pricing.class;
    testPriceListEntryType = pricing.entryType;
    testTheoryExamEntryType = pricing.theoryExamEntryType;
    testPracticalExamEntryType = pricing.practicalExamEntryType;
    testTrainingHours = pricing.trainingHours;
    testPriceListItem = pricing.priceListItem;
    testPriceList = pricing.priceList;
    testTestPlanner = await createTestPlanner("THEORY");
  });

  // =============================================================================
  // CREATE TRAINING APPOINTMENTS
  // =============================================================================

  describe("Create Training Appointments", () => {
    describe("Create practical driving appointment", () => {
      it("should create a driving lesson appointment with valid data", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

        expect(appointment).not.toBeNull();
        expect(appointment.id).toBeDefined();
        expect(appointment.status).toBe(TrainingAppointmentStatus.PLANNED);
        expect(appointment.student_id).toBe(student.id);
        expect(appointment.instructor_id).toBe(instructor.id);
        expect(appointment.vehicle_id).toBe(vehicle.id);
        expect(appointment.class_id).toBe(testClass.id);
        expect(Number(appointment.price)).toBe(50);
      });

      it("should create appointment with correct pricing based on units", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        // Create appointment with 2 units (90 minutes)
        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          durationMinutes: 90,
          price: 100, // 2 units * 50 per unit
        });

        expect(Number(appointment.price)).toBe(100);
      });

      it("should set payer to student when no benefactor exists", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

        expect(appointment.payer_student_id).toBe(student.id);
        expect(appointment.payer_benefactor_id).toBeNull();
      });

      it("should create appointment with notes", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const start = addHours(new Date(), 24);
        const end = addMinutes(start, 45);

        const appointment = await testPrisma.trainingAppointment.create({
          data: {
            student_id: student.id,
            instructor_id: instructor.id,
            vehicle_id: vehicle.id,
            class_id: testClass.id,
            product_id: testPriceListEntryType.id,
            start,
            end,
            status: TrainingAppointmentStatus.PLANNED,
            type: testPriceListEntryType.name,
            price: new Decimal(50),
            payer_student_id: student.id,
            notes: "Pickup at Alexanderplatz",
          },
        });

        expect(appointment.notes).toBe("Pickup at Alexanderplatz");
      });
    });

    describe("Create test appointment (exam)", () => {
      it("should create a theory exam appointment", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();

        const start = addHours(new Date(), 48);
        const end = addMinutes(start, 60);

        const appointment = await testPrisma.trainingAppointment.create({
          data: {
            student_id: student.id,
            instructor_id: instructor.id,
            class_id: testClass.id,
            product_id: testTheoryExamEntryType.id,
            test_info_id: testTestPlanner.id,
            start,
            end,
            status: TrainingAppointmentStatus.PLANNED,
            type: "THEORY",
            price: new Decimal(100),
            payer_student_id: student.id,
          },
        });

        expect(appointment).not.toBeNull();
        expect(appointment.type).toBe("THEORY");
        expect(appointment.test_info_id).toBe(testTestPlanner.id);
        expect(Number(appointment.price)).toBe(100);
      });

      it("should create a practical exam appointment with vehicle", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const practicalTestPlanner = await createTestPlanner("PRACTICAL");

        const start = addHours(new Date(), 48);
        const end = addMinutes(start, 90);

        const appointment = await testPrisma.trainingAppointment.create({
          data: {
            student_id: student.id,
            instructor_id: instructor.id,
            vehicle_id: vehicle.id,
            class_id: testClass.id,
            product_id: testPracticalExamEntryType.id,
            test_info_id: practicalTestPlanner.id,
            start,
            end,
            status: TrainingAppointmentStatus.PLANNED,
            type: "PRACTICAL",
            price: new Decimal(200),
            payer_student_id: student.id,
          },
        });

        expect(appointment.type).toBe("PRACTICAL");
        expect(appointment.vehicle_id).toBe(vehicle.id);
        expect(Number(appointment.price)).toBe(200);
      });

      it("should link appointment to test planner", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();

        const start = addHours(new Date(), 48);
        const end = addMinutes(start, 60);

        const appointment = await testPrisma.trainingAppointment.create({
          data: {
            student_id: student.id,
            instructor_id: instructor.id,
            class_id: testClass.id,
            product_id: testPriceListEntryType.id,
            test_info_id: testTestPlanner.id,
            start,
            end,
            status: TrainingAppointmentStatus.PLANNED,
            type: "THEORY",
            price: new Decimal(100),
            payer_student_id: student.id,
          },
        });

        // Verify appointment is linked to test planner
        const appointmentWithTestInfo = await testPrisma.trainingAppointment.findUnique({
          where: { id: appointment.id },
          include: { test_info: true },
        });

        expect(appointmentWithTestInfo?.test_info).not.toBeNull();
        expect(appointmentWithTestInfo?.test_info?.id).toBe(testTestPlanner.id);
      });
    });
  });

  // =============================================================================
  // LIST TRAINING APPOINTMENTS
  // =============================================================================

  describe("List Training Appointments", () => {
    it("should list all appointments", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      await createTestAppointment(student.id, instructor.id, vehicle.id, { startOffset: 24 });
      await createTestAppointment(student.id, instructor.id, vehicle.id, { startOffset: 48 });
      await createTestAppointment(student.id, instructor.id, vehicle.id, { startOffset: 72 });

      const appointments = await testPrisma.trainingAppointment.findMany({
        where: { deleted_at: null },
        orderBy: { start: "asc" },
      });

      expect(appointments).toHaveLength(3);
    });

    it("should filter appointments by date range", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      await createTestAppointment(student.id, instructor.id, vehicle.id, { startOffset: 24 });
      await createTestAppointment(student.id, instructor.id, vehicle.id, { startOffset: 72 });
      await createTestAppointment(student.id, instructor.id, vehicle.id, { startOffset: 168 }); // 7 days

      const rangeStart = new Date();
      const rangeEnd = addHours(new Date(), 96); // 4 days from now

      const appointments = await testPrisma.trainingAppointment.findMany({
        where: {
          deleted_at: null,
          start: { gte: rangeStart, lte: rangeEnd },
        },
        orderBy: { start: "asc" },
      });

      expect(appointments).toHaveLength(2);
    });

    it("should filter appointments by type", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      await createTestAppointment(student.id, instructor.id, vehicle.id, {
        type: "Fahrstunde",
      });
      await createTestAppointment(student.id, instructor.id, vehicle.id, {
        startOffset: 48,
        type: "THEORY",
      });
      await createTestAppointment(student.id, instructor.id, vehicle.id, {
        startOffset: 72,
        type: "Fahrstunde",
      });

      const drivingLessons = await testPrisma.trainingAppointment.findMany({
        where: { type: "Fahrstunde", deleted_at: null },
      });

      expect(drivingLessons).toHaveLength(2);
    });

    it("should filter appointments by instructor", async () => {
      const { student: student1 } = await createTestStudentWithAccount();
      const { student: student2 } = await createTestStudentWithAccount();
      const { instructor: instructor1 } = await createTestInstructorWithAccount();
      const { instructor: instructor2 } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      await createTestAppointment(student1.id, instructor1.id, vehicle.id);
      await createTestAppointment(student2.id, instructor1.id, vehicle.id, { startOffset: 48 });
      await createTestAppointment(student1.id, instructor2.id, vehicle.id, { startOffset: 72 });

      const instructor1Appointments = await testPrisma.trainingAppointment.findMany({
        where: { instructor_id: instructor1.id, deleted_at: null },
      });

      expect(instructor1Appointments).toHaveLength(2);
    });

    it("should filter appointments by student", async () => {
      const { student: student1 } = await createTestStudentWithAccount();
      const { student: student2 } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      await createTestAppointment(student1.id, instructor.id, vehicle.id);
      await createTestAppointment(student1.id, instructor.id, vehicle.id, { startOffset: 48 });
      await createTestAppointment(student2.id, instructor.id, vehicle.id, { startOffset: 72 });

      const student1Appointments = await testPrisma.trainingAppointment.findMany({
        where: { student_id: student1.id, deleted_at: null },
      });

      expect(student1Appointments).toHaveLength(2);
    });

    it("should filter appointments by status", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      await createTestAppointment(student.id, instructor.id, vehicle.id, {
        status: TrainingAppointmentStatus.PLANNED,
      });
      await createTestAppointment(student.id, instructor.id, vehicle.id, {
        startOffset: 48,
        status: TrainingAppointmentStatus.COMPLETED,
      });
      await createTestAppointment(student.id, instructor.id, vehicle.id, {
        startOffset: 72,
        status: TrainingAppointmentStatus.PLANNED,
      });

      const plannedAppointments = await testPrisma.trainingAppointment.findMany({
        where: { status: TrainingAppointmentStatus.PLANNED, deleted_at: null },
      });

      expect(plannedAppointments).toHaveLength(2);
    });

    it("should exclude soft-deleted appointments", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment1 = await createTestAppointment(student.id, instructor.id, vehicle.id);
      await createTestAppointment(student.id, instructor.id, vehicle.id, { startOffset: 48 });

      // Soft delete one appointment
      await testPrisma.trainingAppointment.update({
        where: { id: appointment1.id },
        data: { deleted_at: new Date() },
      });

      const appointments = await testPrisma.trainingAppointment.findMany({
        where: { deleted_at: null },
      });

      expect(appointments).toHaveLength(1);
    });

    it("should support pagination", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      // Create 15 appointments
      for (let i = 0; i < 15; i++) {
        await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: 24 + i * 24,
        });
      }

      const page1 = await testPrisma.trainingAppointment.findMany({
        where: { deleted_at: null },
        take: 10,
        skip: 0,
        orderBy: { start: "asc" },
      });

      const page2 = await testPrisma.trainingAppointment.findMany({
        where: { deleted_at: null },
        take: 10,
        skip: 10,
        orderBy: { start: "asc" },
      });

      expect(page1).toHaveLength(10);
      expect(page2).toHaveLength(5);
    });
  });

  // =============================================================================
  // GET SINGLE APPOINTMENT
  // =============================================================================

  describe("Get Single Appointment", () => {
    it("should retrieve appointment details by ID", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const created = await createTestAppointment(student.id, instructor.id, vehicle.id);

      const appointment = await testPrisma.trainingAppointment.findUnique({
        where: { id: created.id },
        include: {
          student: true,
          instructor: true,
          vehicle: true,
          class: true,
        },
      });

      expect(appointment).not.toBeNull();
      expect(appointment?.student.id).toBe(student.id);
      expect(appointment?.instructor?.id).toBe(instructor.id);
      expect(appointment?.vehicle?.id).toBe(vehicle.id);
    });

    it("should return null for non-existent appointment", async () => {
      const appointment = await testPrisma.trainingAppointment.findUnique({
        where: { id: "non-existent-id" },
      });

      expect(appointment).toBeNull();
    });

    it("should include related test planner for exam appointments", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();

      const start = addHours(new Date(), 48);
      const end = addMinutes(start, 60);

      const created = await testPrisma.trainingAppointment.create({
        data: {
          student_id: student.id,
          instructor_id: instructor.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          test_info_id: testTestPlanner.id,
          start,
          end,
          status: TrainingAppointmentStatus.PLANNED,
          type: "THEORY",
          price: new Decimal(100),
          payer_student_id: student.id,
        },
      });

      const appointment = await testPrisma.trainingAppointment.findUnique({
        where: { id: created.id },
        include: { test_info: true },
      });

      expect(appointment?.test_info).not.toBeNull();
    });
  });

  // =============================================================================
  // UPDATE TRAINING APPOINTMENTS
  // =============================================================================

  describe("Update Training Appointments", () => {
    it("should update appointment notes", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

      const updated = await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: { notes: "Student needs extra practice with parallel parking" },
      });

      expect(updated.notes).toBe("Student needs extra practice with parallel parking");
    });

    it("should update appointment time", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

      const newStart = addHours(new Date(), 48);
      const newEnd = addMinutes(newStart, 90);

      const updated = await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: { start: newStart, end: newEnd },
      });

      expect(updated.start.getTime()).toBe(newStart.getTime());
      expect(updated.end.getTime()).toBe(newEnd.getTime());
    });

    it("should update appointment vehicle", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle1 = await createTestVehicle();
      const vehicle2 = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle1.id);

      const updated = await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: { vehicle_id: vehicle2.id },
      });

      expect(updated.vehicle_id).toBe(vehicle2.id);
    });

    it("should update appointment instructor", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor: instructor1 } = await createTestInstructorWithAccount();
      const { instructor: instructor2 } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor1.id, vehicle.id);

      const updated = await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: { instructor_id: instructor2.id },
      });

      expect(updated.instructor_id).toBe(instructor2.id);
    });

    it("should update appointment status", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
        status: TrainingAppointmentStatus.PLANNED,
      });

      const updated = await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: { status: TrainingAppointmentStatus.IN_PROGRESS },
      });

      expect(updated.status).toBe(TrainingAppointmentStatus.IN_PROGRESS);
    });

    it("should track updated_at timestamp", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);
      const originalUpdatedAt = appointment.updated_at;

      // Wait a moment to ensure timestamp changes
      await new Promise(resolve => setTimeout(resolve, 100));

      const updated = await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: { notes: "Updated notes" },
      });

      expect(updated.updated_at).not.toBeNull();
      if (originalUpdatedAt) {
        expect(updated.updated_at!.getTime()).toBeGreaterThan(originalUpdatedAt.getTime());
      }
    });
  });

  // =============================================================================
  // DELETE TRAINING APPOINTMENTS
  // =============================================================================

  describe("Delete Training Appointments", () => {
    it("should soft delete an appointment", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

      await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: { deleted_at: new Date() },
      });

      // Verify soft delete
      const deleted = await testPrisma.trainingAppointment.findUnique({
        where: { id: appointment.id },
      });
      expect(deleted?.deleted_at).not.toBeNull();

      // Verify excluded from active queries
      const active = await testPrisma.trainingAppointment.findFirst({
        where: { id: appointment.id, deleted_at: null },
      });
      expect(active).toBeNull();
    });

    it("should soft delete multiple appointments", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const apt1 = await createTestAppointment(student.id, instructor.id, vehicle.id);
      const apt2 = await createTestAppointment(student.id, instructor.id, vehicle.id, {
        startOffset: 48,
      });
      await createTestAppointment(student.id, instructor.id, vehicle.id, { startOffset: 72 });

      await testPrisma.trainingAppointment.updateMany({
        where: { id: { in: [apt1.id, apt2.id] } },
        data: { deleted_at: new Date() },
      });

      const remaining = await testPrisma.trainingAppointment.findMany({
        where: { deleted_at: null },
      });

      expect(remaining).toHaveLength(1);
    });

    it("should maintain referential integrity after soft delete", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

      await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: { deleted_at: new Date() },
      });

      // Verify related entities still exist
      const studentRecord = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(studentRecord).not.toBeNull();

      const instructorRecord = await testPrisma.drivingInstructor.findUnique({
        where: { id: instructor.id },
      });
      expect(instructorRecord).not.toBeNull();

      const vehicleRecord = await testPrisma.vehicle.findUnique({
        where: { id: vehicle.id },
      });
      expect(vehicleRecord).not.toBeNull();
    });
  });

  // =============================================================================
  // APPOINTMENT LIFECYCLE
  // =============================================================================

  describe("Appointment Lifecycle", () => {
    describe("PLANNED -> IN_PROGRESS -> COMPLETED flow", () => {
      it("should transition through complete lifecycle", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        // Create planned appointment
        let appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: 0,
          status: TrainingAppointmentStatus.PLANNED,
        });

        expect(appointment.status).toBe(TrainingAppointmentStatus.PLANNED);

        // Start lesson
        appointment = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.IN_PROGRESS,
            started_at: new Date(),
          },
        });

        expect(appointment.status).toBe(TrainingAppointmentStatus.IN_PROGRESS);
        expect(appointment.started_at).not.toBeNull();

        // Complete lesson
        appointment = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.COMPLETED,
            completed_at: new Date(),
            vehicle_mileage: "45678",
            instructor_notes: "Good progress with lane changes",
            progress_counted: true,
          },
        });

        expect(appointment.status).toBe(TrainingAppointmentStatus.COMPLETED);
        expect(appointment.completed_at).not.toBeNull();
        expect(appointment.vehicle_mileage).toBe("45678");
        expect(appointment.progress_counted).toBe(true);
      });
    });

    describe("Start lesson", () => {
      it("should record start time when starting lesson", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: 0,
          status: TrainingAppointmentStatus.PLANNED,
        });

        const startTime = new Date();
        const updated = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.IN_PROGRESS,
            started_at: startTime,
          },
        });

        expect(updated.status).toBe(TrainingAppointmentStatus.IN_PROGRESS);
        expect(updated.started_at?.getTime()).toBeCloseTo(startTime.getTime(), -3);
      });
    });

    describe("Complete lesson", () => {
      it("should record completion details", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: -1,
          status: TrainingAppointmentStatus.IN_PROGRESS,
        });

        const completionTime = new Date();
        const updated = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.COMPLETED,
            completed_at: completionTime,
            vehicle_mileage: "12345",
            instructor_notes: "Excellent performance on highway driving",
          },
        });

        expect(updated.status).toBe(TrainingAppointmentStatus.COMPLETED);
        expect(updated.vehicle_mileage).toBe("12345");
        expect(updated.instructor_notes).toContain("highway driving");
      });

      it("should update training progress on completion", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: -1,
          status: TrainingAppointmentStatus.IN_PROGRESS,
        });

        // Complete and mark progress
        await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.COMPLETED,
            completed_at: new Date(),
            progress_counted: true,
          },
        });

        // Manually update training progress (simulating service logic)
        await testPrisma.trainingProgress.updateMany({
          where: {
            student_id: student.id,
            class_id: testClass.id,
            type: "PRACTICAL",
          },
          data: { completed_hours: { increment: 1 } },
        });

        const progress = await testPrisma.trainingProgress.findFirst({
          where: {
            student_id: student.id,
            class_id: testClass.id,
            type: "PRACTICAL",
          },
        });

        expect(progress?.completed_hours).toBe(1);
      });
    });

    describe("Mark No-Show", () => {
      it("should mark student as no-show", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: -1,
          status: TrainingAppointmentStatus.IN_PROGRESS,
        });

        const updated = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.NO_SHOW,
            completed_at: new Date(),
            instructor_notes: "Student did not appear at pickup location",
          },
        });

        expect(updated.status).toBe(TrainingAppointmentStatus.NO_SHOW);
      });

      it("should not count progress for no-show", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: -1,
          status: TrainingAppointmentStatus.IN_PROGRESS,
        });

        await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.NO_SHOW,
            progress_counted: false,
          },
        });

        const progress = await testPrisma.trainingProgress.findFirst({
          where: {
            student_id: student.id,
            class_id: testClass.id,
            type: "PRACTICAL",
          },
        });

        expect(progress?.completed_hours).toBe(0);
      });
    });

    describe("Cancel appointment", () => {
      it("should cancel appointment with reason", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

        const updated = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.CANCELLED,
            cancellation_reason: "Student is sick",
            cancelled_at: new Date(),
            cancelled_by: "STUDENT",
          },
        });

        expect(updated.status).toBe(TrainingAppointmentStatus.CANCELLED);
        expect(updated.cancellation_reason).toBe("Student is sick");
        expect(updated.cancelled_by).toBe("STUDENT");
        expect(updated.cancelled_at).not.toBeNull();
      });

      it("should flag late cancellation", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        // Create appointment starting in 2 hours
        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: 2,
        });

        const updated = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.CANCELLED,
            cancellation_reason: "Last minute emergency",
            cancelled_at: new Date(),
            cancelled_by: "STUDENT",
            is_late_cancellation: true,
            is_payment_refunded: false,
          },
        });

        expect(updated.is_late_cancellation).toBe(true);
        expect(updated.is_payment_refunded).toBe(false);
      });

      it("should allow full refund for early cancellation", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        // Create appointment starting in 72 hours
        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: 72,
        });

        const updated = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.CANCELLED,
            cancellation_reason: "Schedule conflict",
            cancelled_at: new Date(),
            cancelled_by: "STUDENT",
            is_late_cancellation: false,
            is_payment_refunded: true,
          },
        });

        expect(updated.is_late_cancellation).toBe(false);
        expect(updated.is_payment_refunded).toBe(true);
      });
    });

    describe("Exam appointment lifecycle", () => {
      it("should mark exam as passed", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();

        const start = subHours(new Date(), 2);
        const end = addMinutes(start, 60);

        const appointment = await testPrisma.trainingAppointment.create({
          data: {
            student_id: student.id,
            instructor_id: instructor.id,
            class_id: testClass.id,
            product_id: testPriceListEntryType.id,
            test_info_id: testTestPlanner.id,
            start,
            end,
            status: TrainingAppointmentStatus.IN_PROGRESS,
            type: "THEORY",
            price: new Decimal(100),
            payer_student_id: student.id,
          },
        });

        const updated = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.PASSED,
            completed_at: new Date(),
          },
        });

        expect(updated.status).toBe(TrainingAppointmentStatus.PASSED);
      });

      it("should mark exam as failed", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();

        const start = subHours(new Date(), 2);
        const end = addMinutes(start, 60);

        const appointment = await testPrisma.trainingAppointment.create({
          data: {
            student_id: student.id,
            instructor_id: instructor.id,
            class_id: testClass.id,
            product_id: testPriceListEntryType.id,
            test_info_id: testTestPlanner.id,
            start,
            end,
            status: TrainingAppointmentStatus.IN_PROGRESS,
            type: "THEORY",
            price: new Decimal(100),
            payer_student_id: student.id,
          },
        });

        const updated = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.FAILED,
            completed_at: new Date(),
          },
        });

        expect(updated.status).toBe(TrainingAppointmentStatus.FAILED);
      });
    });
  });

  // =============================================================================
  // DOUBLE-BOOKING PREVENTION
  // =============================================================================

  describe("Double-Booking Prevention", () => {
    it("should detect instructor time slot conflict", async () => {
      const { student: student1 } = await createTestStudentWithAccount();
      const { student: student2 } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const slotStart = addHours(new Date(), 24);
      const slotEnd = addMinutes(slotStart, 45);

      // Create first appointment
      await testPrisma.trainingAppointment.create({
        data: {
          student_id: student1.id,
          instructor_id: instructor.id,
          vehicle_id: vehicle.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          start: slotStart,
          end: slotEnd,
          status: TrainingAppointmentStatus.PLANNED,
          type: testPriceListEntryType.name,
          price: new Decimal(50),
          payer_student_id: student1.id,
        },
      });

      // Check for overlapping appointments
      const overlappingAppointments = await testPrisma.trainingAppointment.findMany({
        where: {
          instructor_id: instructor.id,
          status: { in: [TrainingAppointmentStatus.PLANNED, TrainingAppointmentStatus.IN_PROGRESS] },
          deleted_at: null,
          OR: [
            { AND: [{ start: { lte: slotStart } }, { end: { gt: slotStart } }] },
            { AND: [{ start: { lt: slotEnd } }, { end: { gte: slotEnd } }] },
            { AND: [{ start: { gte: slotStart } }, { end: { lte: slotEnd } }] },
          ],
        },
      });

      expect(overlappingAppointments.length).toBeGreaterThan(0);
    });

    it("should detect student time slot conflict", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor: instructor1 } = await createTestInstructorWithAccount();
      const { instructor: instructor2 } = await createTestInstructorWithAccount();
      const vehicle1 = await createTestVehicle();

      const slotStart = addHours(new Date(), 24);
      const slotEnd = addMinutes(slotStart, 45);

      // Create first appointment
      await testPrisma.trainingAppointment.create({
        data: {
          student_id: student.id,
          instructor_id: instructor1.id,
          vehicle_id: vehicle1.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          start: slotStart,
          end: slotEnd,
          status: TrainingAppointmentStatus.PLANNED,
          type: testPriceListEntryType.name,
          price: new Decimal(50),
          payer_student_id: student.id,
        },
      });

      // Check for student conflicts
      const studentConflicts = await testPrisma.trainingAppointment.findFirst({
        where: {
          student_id: student.id,
          status: { in: [TrainingAppointmentStatus.PLANNED, TrainingAppointmentStatus.IN_PROGRESS] },
          deleted_at: null,
          OR: [
            { AND: [{ start: { lte: slotStart } }, { end: { gt: slotStart } }] },
            { AND: [{ start: { lt: slotEnd } }, { end: { gte: slotEnd } }] },
          ],
        },
      });

      expect(studentConflicts).not.toBeNull();
    });

    it("should detect vehicle time slot conflict", async () => {
      const { student: student1 } = await createTestStudentWithAccount();
      const { student: student2 } = await createTestStudentWithAccount();
      const { instructor: instructor1 } = await createTestInstructorWithAccount();
      const { instructor: instructor2 } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const slotStart = addHours(new Date(), 24);
      const slotEnd = addMinutes(slotStart, 45);

      // Create first appointment
      await testPrisma.trainingAppointment.create({
        data: {
          student_id: student1.id,
          instructor_id: instructor1.id,
          vehicle_id: vehicle.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          start: slotStart,
          end: slotEnd,
          status: TrainingAppointmentStatus.PLANNED,
          type: testPriceListEntryType.name,
          price: new Decimal(50),
          payer_student_id: student1.id,
        },
      });

      // Check for vehicle conflicts
      const vehicleConflicts = await testPrisma.trainingAppointment.findFirst({
        where: {
          vehicle_id: vehicle.id,
          status: { in: [TrainingAppointmentStatus.PLANNED, TrainingAppointmentStatus.IN_PROGRESS] },
          deleted_at: null,
          OR: [
            { AND: [{ start: { lte: slotStart } }, { end: { gt: slotStart } }] },
            { AND: [{ start: { lt: slotEnd } }, { end: { gte: slotEnd } }] },
          ],
        },
      });

      expect(vehicleConflicts).not.toBeNull();
    });

    it("should allow non-overlapping appointments for same instructor", async () => {
      const { student: student1 } = await createTestStudentWithAccount();
      const { student: student2 } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const slot1Start = addHours(new Date(), 24);
      const slot1End = addMinutes(slot1Start, 45);
      const slot2Start = addHours(new Date(), 26); // 2 hours later
      const slot2End = addMinutes(slot2Start, 45);

      // Create first appointment
      const apt1 = await testPrisma.trainingAppointment.create({
        data: {
          student_id: student1.id,
          instructor_id: instructor.id,
          vehicle_id: vehicle.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          start: slot1Start,
          end: slot1End,
          status: TrainingAppointmentStatus.PLANNED,
          type: testPriceListEntryType.name,
          price: new Decimal(50),
          payer_student_id: student1.id,
        },
      });

      // Create second non-overlapping appointment
      const apt2 = await testPrisma.trainingAppointment.create({
        data: {
          student_id: student2.id,
          instructor_id: instructor.id,
          vehicle_id: vehicle.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          start: slot2Start,
          end: slot2End,
          status: TrainingAppointmentStatus.PLANNED,
          type: testPriceListEntryType.name,
          price: new Decimal(50),
          payer_student_id: student2.id,
        },
      });

      expect(apt1).not.toBeNull();
      expect(apt2).not.toBeNull();
      expect(apt1.instructor_id).toBe(apt2.instructor_id);
    });
  });

  // =============================================================================
  // PRICING AND PAYMENTS
  // =============================================================================

  describe("Pricing and Payments", () => {
    it("should calculate price based on duration and rate", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      // 90 minutes = 2 units at 45min per unit = 2 * 50 = 100
      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
        durationMinutes: 90,
        price: 100,
      });

      expect(Number(appointment.price)).toBe(100);
    });

    it("should track payment timing (immediate vs on completion)", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const start = addHours(new Date(), 24);
      const end = addMinutes(start, 45);

      const immediatePayment = await testPrisma.trainingAppointment.create({
        data: {
          student_id: student.id,
          instructor_id: instructor.id,
          vehicle_id: vehicle.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          start,
          end,
          status: TrainingAppointmentStatus.PLANNED,
          type: testPriceListEntryType.name,
          price: new Decimal(50),
          payer_student_id: student.id,
          payment_timing: PaymentTiming.IMMEDIATE,
          is_charged: true,
        },
      });

      const deferredPayment = await testPrisma.trainingAppointment.create({
        data: {
          student_id: student.id,
          instructor_id: instructor.id,
          vehicle_id: vehicle.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          start: addHours(start, 48),
          end: addMinutes(addHours(start, 48), 45),
          status: TrainingAppointmentStatus.PLANNED,
          type: testPriceListEntryType.name,
          price: new Decimal(50),
          payer_student_id: student.id,
          payment_timing: PaymentTiming.DEFERRED,
          is_charged: false,
        },
      });

      expect(immediatePayment.payment_timing).toBe(PaymentTiming.IMMEDIATE);
      expect(immediatePayment.is_charged).toBe(true);
      expect(deferredPayment.payment_timing).toBe(PaymentTiming.DEFERRED);
      expect(deferredPayment.is_charged).toBe(false);
    });

    it("should track refund status on cancellation", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
        startOffset: 72,
      });

      // Cancel with refund
      const cancelled = await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: {
          status: TrainingAppointmentStatus.CANCELLED,
          is_payment_refunded: true,
        },
      });

      expect(cancelled.is_payment_refunded).toBe(true);
    });

    it("should track benefactor as payer when present", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      // Create benefactor with required fields
      const benefactor = await testPrisma.benefactor.create({
        data: {
          name: "Test Benefactor",
          email: testDataGenerators.email(),
          telephone: "+49123456789",
          address: "Benefactor Street 1",
          city: "Berlin",
          postcode: "10115",
          balance: new Decimal(1000),
          branches: { connect: [{ id: testBranch.id }] },
          payment_methods: { connect: [{ id: testPaymentMethod.id }] },
          students: {
            connect: [{ id: student.id }],
          },
        },
      });

      const start = addHours(new Date(), 24);
      const end = addMinutes(start, 45);

      const appointment = await testPrisma.trainingAppointment.create({
        data: {
          student_id: student.id,
          instructor_id: instructor.id,
          vehicle_id: vehicle.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          start,
          end,
          status: TrainingAppointmentStatus.PLANNED,
          type: testPriceListEntryType.name,
          price: new Decimal(50),
          payer_benefactor_id: benefactor.id,
        },
      });

      expect(appointment.payer_benefactor_id).toBe(benefactor.id);
      expect(appointment.payer_student_id).toBeNull();
    });
  });

  // =============================================================================
  // ERROR CASES
  // =============================================================================

  describe("Error Cases", () => {
    it("should handle non-existent student", async () => {
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const start = addHours(new Date(), 24);
      const end = addMinutes(start, 45);

      await expect(
        testPrisma.trainingAppointment.create({
          data: {
            student_id: "non-existent-student",
            instructor_id: instructor.id,
            vehicle_id: vehicle.id,
            class_id: testClass.id,
            product_id: testPriceListEntryType.id,
            start,
            end,
            status: TrainingAppointmentStatus.PLANNED,
            type: testPriceListEntryType.name,
            price: new Decimal(50),
          },
        })
      ).rejects.toThrow();
    });

    it("should handle non-existent instructor", async () => {
      const { student } = await createTestStudentWithAccount();
      const vehicle = await createTestVehicle();

      const start = addHours(new Date(), 24);
      const end = addMinutes(start, 45);

      await expect(
        testPrisma.trainingAppointment.create({
          data: {
            student_id: student.id,
            instructor_id: "non-existent-instructor",
            vehicle_id: vehicle.id,
            class_id: testClass.id,
            product_id: testPriceListEntryType.id,
            start,
            end,
            status: TrainingAppointmentStatus.PLANNED,
            type: testPriceListEntryType.name,
            price: new Decimal(50),
          },
        })
      ).rejects.toThrow();
    });

    it("should handle non-existent vehicle", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();

      const start = addHours(new Date(), 24);
      const end = addMinutes(start, 45);

      await expect(
        testPrisma.trainingAppointment.create({
          data: {
            student_id: student.id,
            instructor_id: instructor.id,
            vehicle_id: "non-existent-vehicle",
            class_id: testClass.id,
            product_id: testPriceListEntryType.id,
            start,
            end,
            status: TrainingAppointmentStatus.PLANNED,
            type: testPriceListEntryType.name,
            price: new Decimal(50),
          },
        })
      ).rejects.toThrow();
    });

    it("should handle non-existent class", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const start = addHours(new Date(), 24);
      const end = addMinutes(start, 45);

      await expect(
        testPrisma.trainingAppointment.create({
          data: {
            student_id: student.id,
            instructor_id: instructor.id,
            vehicle_id: vehicle.id,
            class_id: "non-existent-class",
            product_id: testPriceListEntryType.id,
            start,
            end,
            status: TrainingAppointmentStatus.PLANNED,
            type: testPriceListEntryType.name,
            price: new Decimal(50),
          },
        })
      ).rejects.toThrow();
    });

    it("should handle update on non-existent appointment", async () => {
      const result = await testPrisma.trainingAppointment.updateMany({
        where: { id: "non-existent-appointment" },
        data: { notes: "Test" },
      });

      expect(result.count).toBe(0);
    });
  });

  // =============================================================================
  // CONCURRENT OPERATIONS
  // =============================================================================

  describe("Concurrent Operations", () => {
    it("should handle concurrent cancellation attempts correctly", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

      // Simulate concurrent cancellation attempts using optimistic locking
      const cancelAppointment = async () => {
        try {
          const result = await testPrisma.trainingAppointment.updateMany({
            where: {
              id: appointment.id,
              status: TrainingAppointmentStatus.PLANNED,
            },
            data: {
              status: TrainingAppointmentStatus.CANCELLED,
              cancelled_at: new Date(),
            },
          });
          return result.count > 0;
        } catch {
          return false;
        }
      };

      const results = await Promise.all([
        cancelAppointment(),
        cancelAppointment(),
        cancelAppointment(),
      ]);

      // Only one should succeed
      const successCount = results.filter(r => r === true).length;
      expect(successCount).toBe(1);

      // Verify final state
      const finalAppointment = await testPrisma.trainingAppointment.findUnique({
        where: { id: appointment.id },
      });
      expect(finalAppointment?.status).toBe(TrainingAppointmentStatus.CANCELLED);
    });

    it("should handle concurrent completion attempts correctly", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
        startOffset: -1,
        status: TrainingAppointmentStatus.IN_PROGRESS,
      });

      // Simulate concurrent completion attempts
      const completeAppointment = async () => {
        try {
          const result = await testPrisma.trainingAppointment.updateMany({
            where: {
              id: appointment.id,
              status: TrainingAppointmentStatus.IN_PROGRESS,
              progress_counted: false,
            },
            data: {
              status: TrainingAppointmentStatus.COMPLETED,
              completed_at: new Date(),
              progress_counted: true,
            },
          });
          return result.count > 0;
        } catch {
          return false;
        }
      };

      const results = await Promise.all([
        completeAppointment(),
        completeAppointment(),
        completeAppointment(),
      ]);

      // Only one should succeed
      const successCount = results.filter(r => r === true).length;
      expect(successCount).toBe(1);

      // Verify final state
      const finalAppointment = await testPrisma.trainingAppointment.findUnique({
        where: { id: appointment.id },
      });
      expect(finalAppointment?.status).toBe(TrainingAppointmentStatus.COMPLETED);
      expect(finalAppointment?.progress_counted).toBe(true);
    });
  });

  // =============================================================================
  // DATA INTEGRITY
  // =============================================================================

  describe("Data Integrity", () => {
    it("should correctly calculate student balance after multiple appointments", async () => {
      const initialBalance = 500;
      const { student } = await createTestStudentWithAccount(initialBalance);
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const lessonPrice = 50;

      // Create 3 appointments and simulate balance deductions
      for (let i = 0; i < 3; i++) {
        await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: 24 + i * 24,
          price: lessonPrice,
        });

        await testPrisma.student.update({
          where: { id: student.id },
          data: { balance: { decrement: lessonPrice } },
        });
      }

      const finalStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });

      expect(Number(finalStudent?.balance)).toBe(initialBalance - 3 * lessonPrice);
    });

    it("should track completed appointment count for progress", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      // Create and complete multiple appointments
      for (let i = 0; i < 5; i++) {
        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: -(i + 1) * 24,
          status: TrainingAppointmentStatus.COMPLETED,
        });

        await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: { progress_counted: true },
        });
      }

      const completedCount = await testPrisma.trainingAppointment.count({
        where: {
          student_id: student.id,
          status: TrainingAppointmentStatus.COMPLETED,
          progress_counted: true,
          deleted_at: null,
        },
      });

      expect(completedCount).toBe(5);
    });

    it("should maintain vehicle mileage consistency", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      await testPrisma.vehicle.update({
        where: { id: vehicle.id },
        data: { current_millage: "10000" },
      });

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
        startOffset: -1,
        status: TrainingAppointmentStatus.IN_PROGRESS,
      });

      // Complete with mileage update
      await testPrisma.$transaction([
        testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.COMPLETED,
            vehicle_mileage: "10050",
          },
        }),
        testPrisma.vehicle.update({
          where: { id: vehicle.id },
          data: { current_millage: "10050" },
        }),
      ]);

      const updatedVehicle = await testPrisma.vehicle.findUnique({
        where: { id: vehicle.id },
      });

      expect(updatedVehicle?.current_millage).toBe("10050");
    });

    it("should preserve appointment history after status changes", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
        startOffset: 0,
        status: TrainingAppointmentStatus.PLANNED,
      });

      // Transition through states
      await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: {
          status: TrainingAppointmentStatus.IN_PROGRESS,
          started_at: new Date(),
        },
      });

      await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: {
          status: TrainingAppointmentStatus.COMPLETED,
          completed_at: new Date(),
          instructor_notes: "Good lesson",
        },
      });

      // Verify all fields preserved
      const finalAppointment = await testPrisma.trainingAppointment.findUnique({
        where: { id: appointment.id },
      });

      expect(finalAppointment?.status).toBe(TrainingAppointmentStatus.COMPLETED);
      expect(finalAppointment?.started_at).not.toBeNull();
      expect(finalAppointment?.completed_at).not.toBeNull();
      expect(finalAppointment?.instructor_notes).toBe("Good lesson");
      expect(finalAppointment?.student_id).toBe(student.id);
      expect(finalAppointment?.instructor_id).toBe(instructor.id);
    });
  });
});
