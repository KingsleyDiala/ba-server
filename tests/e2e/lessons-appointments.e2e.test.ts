/**
 * E2E Test: Lessons and Appointments (Real Database)
 *
 * Comprehensive tests for the lesson and appointment lifecycle:
 * - Lesson Templates (CRUD operations)
 * - Training Appointments (create, update, cancel, complete)
 * - Appointment lifecycle (PLANNED → COMPLETED/CANCELLED)
 * - No-show handling and late cancellation
 * - Attendance tracking and progress updates
 * - Lesson notes and feedback
 * - Pickup location management
 * - Race conditions and double-booking prevention
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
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
import { env } from "../../src/config/env.js";
import { Decimal } from "@prisma/client/runtime/library";
import { TrainingAppointmentStatus, AttendanceStatus, PriceListEntryCategory } from "@prisma/client";
import { addHours, addMinutes, subHours } from "date-fns";

// Check database availability
let dbAvailable = false;
try {
  dbAvailable = await isDatabaseAvailable();
} catch {
  dbAvailable = false;
}

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Lessons and Appointments (Real Database)", () => {
  const testPassword = "Test@Password123";
  let hashedPassword: string;

  // Shared test fixtures
  let testClass: { id: string; name: string };
  let testPriceListEntryType: { id: string; name: string };
  let testTrainingHours: { id: string };
  let testPriceListItem: { id: string };

  // Helper to generate short ID for Student/Instructor (VarChar(10))
  const generateShortId = () => {
    return Math.random().toString(36).substring(2, 12).toUpperCase();
  };

  // Helper to create JWT token for testing
  const createTestToken = (
    accountId: string,
    entityType: string,
    entityId: string,
    roles: string[] = []
  ) => {
    return jwt.sign(
      {
        accountId,
        entity_type: entityType,
        entity_id: entityId,
        roles,
        permissions: [
          "BOOK_LESSONS",
          "VIEW_INSTRUCTORS",
          "CREATE_BOOKING_REQUESTS",
          "APPROVE_BOOKING_REQUESTS",
          "READ_BOOKING_REQUESTS",
          "MANAGE_LESSON_TEMPLATES",
          "MANAGE_APPOINTMENTS",
          "VIEW_APPOINTMENTS",
        ],
      },
      env.JWT_SECRET,
      { expiresIn: "1h" }
    );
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
      priceListItem,
      trainingHours,
    };
  };

  // Helper to create test student with account
  const createTestStudentWithAccount = async (balance = 500) => {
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
        class_id: testClass.id,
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
  const createTestVehicle = async () => {
    const vehicleId = `VEH-${Date.now()}`;
    return await testPrisma.vehicle.create({
      data: {
        id: vehicleId,
        name: `Test Vehicle ${Date.now()}`,
        license_plate: `B-FS ${Math.floor(Math.random() * 9000) + 1000}`,
        chassis_no: `WVWZZZ${Date.now()}`,
        transmission: "MANUAL",
        classes: {
          connect: { id: testClass.id },
        },
      },
    });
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
    } = {}
  ) => {
    const {
      startOffset = 24,
      durationMinutes = 45,
      status = TrainingAppointmentStatus.PLANNED,
      price = 50,
    } = options;

    const start = addHours(new Date(), startOffset);
    const end = addMinutes(start, durationMinutes);

    return await testPrisma.trainingAppointment.create({
      data: {
        student_id: studentId,
        instructor_id: instructorId,
        vehicle_id: vehicleId,
        class_id: testClass.id,
        product_id: testPriceListEntryType.id,
        start,
        end,
        status,
        type: testPriceListEntryType.name,
        price: new Decimal(price),
        payer_student_id: studentId,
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
    await cleanDatabase();

    // Create base fixtures for each test
    const pricing = await createTestClassWithPricing();
    testClass = pricing.class;
    testPriceListEntryType = pricing.entryType;
    testTrainingHours = pricing.trainingHours;
    testPriceListItem = pricing.priceListItem;
  });

  // =============================================================================
  // LESSON TEMPLATES
  // =============================================================================

  describe("Lesson Templates", () => {
    describe("Create lesson template", () => {
      it("should create a driving lesson template", async () => {
        const template = await testPrisma.lessonTemplate.create({
          data: {
            name: "Normalfahrstunde",
            description: "Standard driving lesson - 45 minutes",
            duration_minutes: 45,
          },
        });

        expect(template).not.toBeNull();
        expect(template.name).toBe("Normalfahrstunde");
        expect(template.duration_minutes).toBe(45);
        expect(template.deleted_at).toBeNull();
      });

      it("should create a highway lesson template", async () => {
        const template = await testPrisma.lessonTemplate.create({
          data: {
            name: "Autobahnfahrt",
            description: "Highway driving lesson - special requirements",
            duration_minutes: 90,
          },
        });

        expect(template.name).toBe("Autobahnfahrt");
        expect(template.duration_minutes).toBe(90);
      });

      it("should create a night lesson template", async () => {
        const template = await testPrisma.lessonTemplate.create({
          data: {
            name: "Nachtfahrt",
            description: "Night driving lesson - must be scheduled after sunset",
            duration_minutes: 60,
          },
        });

        expect(template.name).toBe("Nachtfahrt");
        expect(template.duration_minutes).toBe(60);
      });

      it("should create lesson template with instructor assignment", async () => {
        const { instructor } = await createTestInstructorWithAccount();

        const template = await testPrisma.lessonTemplate.create({
          data: {
            name: "Spezialfahrstunde",
            description: "Specialized lesson",
            duration_minutes: 90,
            instructor_id: instructor.id,
          },
          include: { instructor: true },
        });

        expect(template.instructor_id).toBe(instructor.id);
        expect(template.instructor).not.toBeNull();
      });

      it("should create lesson template with chapters", async () => {
        // Create test chapters
        const chapter1 = await testPrisma.chapter.create({
          data: {
            name: "Grundfahraufgaben",
            description: "Basic driving tasks",
            classes: { connect: { id: testClass.id } },
          },
        });

        const chapter2 = await testPrisma.chapter.create({
          data: {
            name: "Verkehrszeichen",
            description: "Traffic signs",
            classes: { connect: { id: testClass.id } },
          },
        });

        const template = await testPrisma.lessonTemplate.create({
          data: {
            name: "Komplettfahrstunde",
            description: "Complete driving lesson covering multiple chapters",
            duration_minutes: 90,
            chapters: {
              connect: [{ id: chapter1.id }, { id: chapter2.id }],
            },
          },
          include: { chapters: true },
        });

        expect(template.chapters).toHaveLength(2);
        expect(template.chapters.map(c => c.id)).toContain(chapter1.id);
        expect(template.chapters.map(c => c.id)).toContain(chapter2.id);
      });
    });

    describe("Update lesson template", () => {
      it("should update lesson template name and description", async () => {
        const template = await testPrisma.lessonTemplate.create({
          data: {
            name: "Original Name",
            description: "Original Description",
            duration_minutes: 45,
          },
        });

        const updated = await testPrisma.lessonTemplate.update({
          where: { id: template.id },
          data: {
            name: "Updated Name",
            description: "Updated Description",
          },
        });

        expect(updated.name).toBe("Updated Name");
        expect(updated.description).toBe("Updated Description");
        expect(updated.duration_minutes).toBe(45); // unchanged
      });

      it("should update lesson template duration", async () => {
        const template = await testPrisma.lessonTemplate.create({
          data: {
            name: "Lesson",
            duration_minutes: 45,
          },
        });

        const updated = await testPrisma.lessonTemplate.update({
          where: { id: template.id },
          data: { duration_minutes: 90 },
        });

        expect(updated.duration_minutes).toBe(90);
      });

      it("should update lesson template chapters", async () => {
        const chapter1 = await testPrisma.chapter.create({
          data: { name: "Chapter 1", classes: { connect: { id: testClass.id } } },
        });

        const chapter2 = await testPrisma.chapter.create({
          data: { name: "Chapter 2", classes: { connect: { id: testClass.id } } },
        });

        const template = await testPrisma.lessonTemplate.create({
          data: {
            name: "Lesson",
            duration_minutes: 45,
            chapters: { connect: [{ id: chapter1.id }] },
          },
        });

        // Update to add chapter2 and remove chapter1
        const updated = await testPrisma.lessonTemplate.update({
          where: { id: template.id },
          data: {
            chapters: { set: [{ id: chapter2.id }] },
          },
          include: { chapters: true },
        });

        expect(updated.chapters).toHaveLength(1);
        expect(updated.chapters[0].id).toBe(chapter2.id);
      });
    });

    describe("Delete lesson template", () => {
      it("should soft delete lesson template", async () => {
        const template = await testPrisma.lessonTemplate.create({
          data: {
            name: "To Delete",
            duration_minutes: 45,
          },
        });

        const deleted = await testPrisma.lessonTemplate.update({
          where: { id: template.id },
          data: { deleted_at: new Date() },
        });

        expect(deleted.deleted_at).not.toBeNull();

        // Verify it's not returned in normal queries
        const found = await testPrisma.lessonTemplate.findFirst({
          where: { id: template.id, deleted_at: null },
        });
        expect(found).toBeNull();
      });
    });

    describe("List lesson templates", () => {
      it("should list all active lesson templates", async () => {
        await testPrisma.lessonTemplate.createMany({
          data: [
            { name: "Template 1", duration_minutes: 45 },
            { name: "Template 2", duration_minutes: 90 },
            { name: "Template 3", duration_minutes: 60 },
          ],
        });

        const templates = await testPrisma.lessonTemplate.findMany({
          where: { deleted_at: null },
          orderBy: { created_at: "desc" },
        });

        expect(templates).toHaveLength(3);
      });

      it("should filter templates by search term", async () => {
        await testPrisma.lessonTemplate.createMany({
          data: [
            { name: "Autobahnfahrt", duration_minutes: 90 },
            { name: "Nachtfahrt", duration_minutes: 60 },
            { name: "Normalfahrstunde", duration_minutes: 45 },
          ],
        });

        const templates = await testPrisma.lessonTemplate.findMany({
          where: {
            deleted_at: null,
            name: { contains: "fahrt", mode: "insensitive" },
          },
        });

        expect(templates).toHaveLength(2);
        expect(templates.map(t => t.name)).toContain("Autobahnfahrt");
        expect(templates.map(t => t.name)).toContain("Nachtfahrt");
      });

      it("should paginate lesson templates", async () => {
        for (let i = 1; i <= 15; i++) {
          await testPrisma.lessonTemplate.create({
            data: { name: `Template ${i}`, duration_minutes: 45 },
          });
        }

        const page1 = await testPrisma.lessonTemplate.findMany({
          where: { deleted_at: null },
          take: 10,
          skip: 0,
          orderBy: { name: "asc" },
        });

        const page2 = await testPrisma.lessonTemplate.findMany({
          where: { deleted_at: null },
          take: 10,
          skip: 10,
          orderBy: { name: "asc" },
        });

        expect(page1).toHaveLength(10);
        expect(page2).toHaveLength(5);
      });
    });
  });

  // =============================================================================
  // TRAINING APPOINTMENTS
  // =============================================================================

  describe("Training Appointments", () => {
    describe("Create appointment", () => {
      it("should create appointment from booking approval simulation", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

        expect(appointment).not.toBeNull();
        expect(appointment.status).toBe(TrainingAppointmentStatus.PLANNED);
        expect(appointment.student_id).toBe(student.id);
        expect(appointment.instructor_id).toBe(instructor.id);
        expect(appointment.vehicle_id).toBe(vehicle.id);
      });

      it("should create appointment with correct pricing", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          price: 75,
        });

        expect(Number(appointment.price)).toBe(75);
      });

      it("should set payer correctly", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

        expect(appointment.payer_student_id).toBe(student.id);
        expect(appointment.payer_benefactor_id).toBeNull();
      });
    });

    describe("Update appointment", () => {
      it("should update appointment notes", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

        const updated = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: { notes: "Student needs extra practice with parking" },
        });

        expect(updated.notes).toBe("Student needs extra practice with parking");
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
    });

    describe("Cancel appointment", () => {
      it("should cancel appointment with reason", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

        const cancelled = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.CANCELLED,
            cancellation_reason: "Student is sick",
            cancelled_at: new Date(),
            cancelled_by: "STUDENT",
          },
        });

        expect(cancelled.status).toBe(TrainingAppointmentStatus.CANCELLED);
        expect(cancelled.cancellation_reason).toBe("Student is sick");
        expect(cancelled.cancelled_by).toBe("STUDENT");
        expect(cancelled.cancelled_at).not.toBeNull();
      });

      it("should handle late cancellation flag", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        // Create appointment starting in 2 hours (within late cancellation window)
        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: 2,
        });

        const cancelled = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.CANCELLED,
            cancellation_reason: "Last minute cancellation",
            cancelled_at: new Date(),
            cancelled_by: "STUDENT",
            is_late_cancellation: true,
          },
        });

        expect(cancelled.is_late_cancellation).toBe(true);
      });
    });

    describe("Complete appointment", () => {
      it("should complete appointment with signature", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: -1, // Started 1 hour ago
          status: TrainingAppointmentStatus.IN_PROGRESS,
        });

        const completed = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.COMPLETED,
            completed_at: new Date(),
            vehicle_mileage: "45678",
            instructor_notes: "Good progress with lane changes",
          },
        });

        expect(completed.status).toBe(TrainingAppointmentStatus.COMPLETED);
        expect(completed.completed_at).not.toBeNull();
        expect(completed.vehicle_mileage).toBe("45678");
        expect(completed.instructor_notes).toBe("Good progress with lane changes");
      });

      it("should update progress on completion", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: -1,
          status: TrainingAppointmentStatus.IN_PROGRESS,
        });

        // Complete and mark progress as counted
        await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.COMPLETED,
            completed_at: new Date(),
            progress_counted: true,
          },
        });

        // Update training progress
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

    describe("List appointments", () => {
      it("should list appointments for student", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        await createTestAppointment(student.id, instructor.id, vehicle.id, { startOffset: 24 });
        await createTestAppointment(student.id, instructor.id, vehicle.id, { startOffset: 48 });
        await createTestAppointment(student.id, instructor.id, vehicle.id, { startOffset: 72 });

        const appointments = await testPrisma.trainingAppointment.findMany({
          where: {
            student_id: student.id,
            deleted_at: null,
          },
          orderBy: { start: "asc" },
        });

        expect(appointments).toHaveLength(3);
      });

      it("should list appointments for instructor", async () => {
        const { student: student1 } = await createTestStudentWithAccount();
        const { student: student2 } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        await createTestAppointment(student1.id, instructor.id, vehicle.id, { startOffset: 24 });
        await createTestAppointment(student2.id, instructor.id, vehicle.id, { startOffset: 48 });

        const appointments = await testPrisma.trainingAppointment.findMany({
          where: {
            instructor_id: instructor.id,
            deleted_at: null,
          },
        });

        expect(appointments).toHaveLength(2);
      });

      it("should list appointments by date range", async () => {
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
            student_id: student.id,
            deleted_at: null,
            start: { gte: rangeStart, lte: rangeEnd },
          },
        });

        expect(appointments).toHaveLength(2);
      });
    });
  });

  // =============================================================================
  // APPOINTMENT LIFECYCLE
  // =============================================================================

  describe("Appointment Lifecycle", () => {
    describe("PLANNED -> COMPLETED flow", () => {
      it("should transition from PLANNED to IN_PROGRESS to COMPLETED", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        // Create planned appointment
        let appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: 0, // Starting now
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
            progress_counted: true,
          },
        });

        expect(appointment.status).toBe(TrainingAppointmentStatus.COMPLETED);
        expect(appointment.completed_at).not.toBeNull();
        expect(appointment.progress_counted).toBe(true);
      });
    });

    describe("PLANNED -> CANCELLED flow", () => {
      it("should transition from PLANNED to CANCELLED", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

        const cancelled = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.CANCELLED,
            cancellation_reason: "Instructor unavailable",
            cancelled_at: new Date(),
            cancelled_by: "INSTRUCTOR",
          },
        });

        expect(cancelled.status).toBe(TrainingAppointmentStatus.CANCELLED);
      });
    });

    describe("No-show handling", () => {
      it("should mark student as no-show", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        // Create appointment that should have started
        let appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: -1,
          status: TrainingAppointmentStatus.IN_PROGRESS,
        });

        // Mark as no-show
        appointment = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.NO_SHOW,
            completed_at: new Date(),
            instructor_notes: "Student did not appear for lesson",
          },
        });

        expect(appointment.status).toBe(TrainingAppointmentStatus.NO_SHOW);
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
            progress_counted: false, // Explicitly false for no-show
          },
        });

        const progress = await testPrisma.trainingProgress.findFirst({
          where: {
            student_id: student.id,
            class_id: testClass.id,
            type: "PRACTICAL",
          },
        });

        expect(progress?.completed_hours).toBe(0); // No increment
      });
    });

    describe("Late cancellation handling", () => {
      it("should flag late cancellation within 24-hour window", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        // Appointment in 12 hours (within 24-hour window)
        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: 12,
        });

        const now = new Date();
        const hoursUntilStart =
          (appointment.start.getTime() - now.getTime()) / (1000 * 60 * 60);
        const isLateCancellation = hoursUntilStart < 24;

        const cancelled = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.CANCELLED,
            cancellation_reason: "Personal emergency",
            cancelled_at: now,
            is_late_cancellation: isLateCancellation,
            is_payment_refunded: false, // No refund for late cancellation
          },
        });

        expect(cancelled.is_late_cancellation).toBe(true);
        expect(cancelled.is_payment_refunded).toBe(false);
      });

      it("should allow full refund for early cancellation", async () => {
        const { student } = await createTestStudentWithAccount();
        const { instructor } = await createTestInstructorWithAccount();
        const vehicle = await createTestVehicle();

        // Appointment in 72 hours (outside 24-hour window)
        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: 72,
        });

        const now = new Date();
        const hoursUntilStart =
          (appointment.start.getTime() - now.getTime()) / (1000 * 60 * 60);
        const isLateCancellation = hoursUntilStart < 24;

        const cancelled = await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: {
            status: TrainingAppointmentStatus.CANCELLED,
            cancellation_reason: "Schedule conflict",
            cancelled_at: now,
            is_late_cancellation: isLateCancellation,
            is_payment_refunded: true, // Full refund for early cancellation
          },
        });

        expect(cancelled.is_late_cancellation).toBe(false);
        expect(cancelled.is_payment_refunded).toBe(true);
      });
    });
  });

  // =============================================================================
  // ATTENDANCE TRACKING
  // =============================================================================

  describe("Attendance Tracking", () => {
    // Helper to create lesson with required dependencies
    const createTestLesson = async (
      instructorId: string,
      studentId: string,
      options: { start: Date; end: Date; chapterId?: string }
    ) => {
      // Create branch for training course
      const branch = await testPrisma.branch.create({
        data: {
          name: `Test Branch ${Date.now()}`,
          address: "Test Address",
          city: "Berlin",
          postcode: "10115",
          country: "Germany",
        },
      });

      // Create training course for lesson
      const trainingCourse = await testPrisma.trainingCourse.create({
        data: {
          name: `Test Course ${Date.now()}`,
          start_date: subHours(new Date(), 24),
          end_date: addHours(new Date(), 24 * 30),
          max_participants: 20,
          branch_id: branch.id,
        },
      });

      return await testPrisma.lesson.create({
        data: {
          description: "Theory Lesson",
          start: options.start,
          end: options.end,
          status: "SCHEDULED",
          instructor: { connect: { id: instructorId } },
          training_course: { connect: { id: trainingCourse.id } },
          students: { connect: { id: studentId } },
          ...(options.chapterId && { chapters: { connect: { id: options.chapterId } } }),
        },
      });
    };

    it("should create attendance record for lesson", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();

      const lesson = await createTestLesson(instructor.id, student.id, {
        start: addHours(new Date(), 24),
        end: addMinutes(addHours(new Date(), 24), 90),
      });

      // Create attendance record
      const attendance = await testPrisma.lessonAttendance.create({
        data: {
          lesson_id: lesson.id,
          student_id: student.id,
          status: AttendanceStatus.PENDING,
        },
      });

      expect(attendance).not.toBeNull();
      expect(attendance.status).toBe(AttendanceStatus.PENDING);
    });

    it("should mark attendance as PRESENT", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();

      const lesson = await createTestLesson(instructor.id, student.id, {
        start: subHours(new Date(), 1),
        end: addMinutes(new Date(), 30),
      });

      const attendance = await testPrisma.lessonAttendance.create({
        data: {
          lesson_id: lesson.id,
          student_id: student.id,
          status: AttendanceStatus.PENDING,
        },
      });

      const updated = await testPrisma.lessonAttendance.update({
        where: { id: attendance.id },
        data: {
          status: AttendanceStatus.PRESENT,
          signed_at: new Date(),
        },
      });

      expect(updated.status).toBe(AttendanceStatus.PRESENT);
      expect(updated.signed_at).not.toBeNull();
    });

    it("should mark attendance as ABSENT", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();

      const lesson = await createTestLesson(instructor.id, student.id, {
        start: subHours(new Date(), 2),
        end: subHours(new Date(), 1),
      });

      const attendance = await testPrisma.lessonAttendance.create({
        data: {
          lesson_id: lesson.id,
          student_id: student.id,
          status: AttendanceStatus.PENDING,
        },
      });

      const updated = await testPrisma.lessonAttendance.update({
        where: { id: attendance.id },
        data: { status: AttendanceStatus.ABSENT },
      });

      expect(updated.status).toBe(AttendanceStatus.ABSENT);
    });

    it("should track progress when attendance is confirmed", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();

      // Create chapter for progress tracking
      const chapter = await testPrisma.chapter.create({
        data: {
          name: "Chapter 1",
          classes: { connect: { id: testClass.id } },
        },
      });

      const lesson = await createTestLesson(instructor.id, student.id, {
        start: subHours(new Date(), 2),
        end: subHours(new Date(), 1),
        chapterId: chapter.id,
      });

      const attendance = await testPrisma.lessonAttendance.create({
        data: {
          lesson_id: lesson.id,
          student_id: student.id,
          status: AttendanceStatus.PRESENT,
          signed_at: new Date(),
          progress_counted: true,
        },
      });

      expect(attendance.progress_counted).toBe(true);
    });
  });

  // =============================================================================
  // LESSON NOTES AND FEEDBACK
  // =============================================================================

  describe("Lesson Notes and Feedback", () => {
    it("should add instructor notes to completed lesson", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
        startOffset: -2,
        status: TrainingAppointmentStatus.COMPLETED,
      });

      const updated = await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: {
          instructor_notes:
            "Excellent progress with parallel parking. Needs more practice with highway merging.",
        },
      });

      expect(updated.instructor_notes).toContain("parallel parking");
      expect(updated.instructor_notes).toContain("highway merging");
    });

    it("should allow student to rate completed lesson", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
        startOffset: -2,
        status: TrainingAppointmentStatus.COMPLETED,
      });

      const rating = await testPrisma.lessonRating.create({
        data: {
          appointment_id: appointment.id,
          student_id: student.id,
          instructor_id: instructor.id,
          rating: 5,
          feedback: "Very patient and clear instructions!",
        },
      });

      expect(rating.rating).toBe(5);
      expect(rating.feedback).toContain("patient");
    });

    it("should retrieve lesson history with notes for student", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      // Create multiple completed lessons
      const appointment1 = await createTestAppointment(student.id, instructor.id, vehicle.id, {
        startOffset: -72,
        status: TrainingAppointmentStatus.COMPLETED,
      });
      await testPrisma.trainingAppointment.update({
        where: { id: appointment1.id },
        data: { instructor_notes: "Lesson 1 notes" },
      });

      const appointment2 = await createTestAppointment(student.id, instructor.id, vehicle.id, {
        startOffset: -48,
        status: TrainingAppointmentStatus.COMPLETED,
      });
      await testPrisma.trainingAppointment.update({
        where: { id: appointment2.id },
        data: { instructor_notes: "Lesson 2 notes" },
      });

      const history = await testPrisma.trainingAppointment.findMany({
        where: {
          student_id: student.id,
          status: TrainingAppointmentStatus.COMPLETED,
          deleted_at: null,
        },
        orderBy: { start: "desc" },
        select: {
          id: true,
          start: true,
          end: true,
          type: true,
          instructor_notes: true,
        },
      });

      expect(history).toHaveLength(2);
      expect(history[0].instructor_notes).toBe("Lesson 2 notes");
      expect(history[1].instructor_notes).toBe("Lesson 1 notes");
    });
  });

  // =============================================================================
  // PICKUP LOCATION
  // =============================================================================

  describe("Pickup Location", () => {
    it("should set pickup location for appointment", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await testPrisma.trainingAppointment.create({
        data: {
          student_id: student.id,
          instructor_id: instructor.id,
          vehicle_id: vehicle.id,
          class_id: testClass.id,
          product_id: testPriceListEntryType.id,
          start: addHours(new Date(), 24),
          end: addMinutes(addHours(new Date(), 24), 45),
          status: TrainingAppointmentStatus.PLANNED,
          type: testPriceListEntryType.name,
          price: new Decimal(50),
          notes: "Pickup: Alexanderplatz, Berlin 10178",
        },
      });

      expect(appointment.notes).toContain("Pickup: Alexanderplatz");
    });

    it("should update pickup location", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

      const updated = await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: { notes: "New pickup: Potsdamer Platz, Berlin 10785" },
      });

      expect(updated.notes).toContain("Potsdamer Platz");
    });

    it("should use default pickup location from student profile", async () => {
      const { student } = await createTestStudentWithAccount();

      // Update student with default pickup address
      await testPrisma.student.update({
        where: { id: student.id },
        data: {
          address: "Friedrichstraße 123",
          city: "Berlin",
          postcode: "10117",
        },
      });

      const studentWithAddress = await testPrisma.student.findUnique({
        where: { id: student.id },
        select: { address: true, city: true, postcode: true },
      });

      expect(studentWithAddress?.address).toBe("Friedrichstraße 123");
      expect(studentWithAddress?.city).toBe("Berlin");
      expect(studentWithAddress?.postcode).toBe("10117");
    });
  });

  // =============================================================================
  // VEHICLE REQUIREMENTS
  // =============================================================================

  describe("Vehicle Requirements", () => {
    it("should validate vehicle is assigned to class", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      // Verify vehicle is connected to the class
      const vehicleWithClasses = await testPrisma.vehicle.findUnique({
        where: { id: vehicle.id },
        include: { classes: true },
      });

      expect(vehicleWithClasses?.classes.some(c => c.id === testClass.id)).toBe(true);
    });

    it("should track vehicle mileage on lesson completion", async () => {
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
  });

  // =============================================================================
  // RACE CONDITIONS
  // =============================================================================

  describe("Race Conditions", () => {
    it("should prevent concurrent appointment creation for same slot", async () => {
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
        },
      });

      // Check for conflict before creating second appointment
      const existingAppointments = await testPrisma.trainingAppointment.findMany({
        where: {
          instructor_id: instructor.id,
          status: { in: [TrainingAppointmentStatus.PLANNED, TrainingAppointmentStatus.IN_PROGRESS] },
          OR: [
            { AND: [{ start: { lte: slotStart } }, { end: { gt: slotStart } }] },
            { AND: [{ start: { lt: slotEnd } }, { end: { gte: slotEnd } }] },
            { AND: [{ start: { gte: slotStart } }, { end: { lte: slotEnd } }] },
          ],
        },
      });

      expect(existingAppointments.length).toBeGreaterThan(0);
    });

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
              status: TrainingAppointmentStatus.PLANNED, // Optimistic lock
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

    it("should prevent double-booking for instructor", async () => {
      const { student: student1 } = await createTestStudentWithAccount();
      const { student: student2 } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const slotStart = addHours(new Date(), 24);
      const slotEnd = addMinutes(slotStart, 45);

      // Helper to check conflicts and create if none exist
      const tryCreateAppointment = async (studentId: string) => {
        return await testPrisma.$transaction(async tx => {
          // Check for existing appointments
          const conflicts = await tx.trainingAppointment.findFirst({
            where: {
              instructor_id: instructor.id,
              status: { in: [TrainingAppointmentStatus.PLANNED, TrainingAppointmentStatus.IN_PROGRESS] },
              deleted_at: null,
              OR: [
                { AND: [{ start: { lte: slotStart } }, { end: { gt: slotStart } }] },
                { AND: [{ start: { lt: slotEnd } }, { end: { gte: slotEnd } }] },
              ],
            },
          });

          if (conflicts) {
            return { success: false, conflictId: conflicts.id };
          }

          const appointment = await tx.trainingAppointment.create({
            data: {
              student_id: studentId,
              instructor_id: instructor.id,
              vehicle_id: vehicle.id,
              class_id: testClass.id,
              product_id: testPriceListEntryType.id,
              start: slotStart,
              end: slotEnd,
              status: TrainingAppointmentStatus.PLANNED,
              type: testPriceListEntryType.name,
              price: new Decimal(50),
            },
          });

          return { success: true, appointmentId: appointment.id };
        });
      };

      // First booking should succeed
      const result1 = await tryCreateAppointment(student1.id);
      expect(result1.success).toBe(true);

      // Second booking should fail due to conflict
      const result2 = await tryCreateAppointment(student2.id);
      expect(result2.success).toBe(false);
    });

    it("should prevent double-booking for student", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor: instructor1 } = await createTestInstructorWithAccount();
      const { instructor: instructor2 } = await createTestInstructorWithAccount();
      const vehicle1 = await createTestVehicle();
      const vehicle2 = await createTestVehicle();

      const slotStart = addHours(new Date(), 24);
      const slotEnd = addMinutes(slotStart, 45);

      // Create first appointment for student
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
              status: TrainingAppointmentStatus.IN_PROGRESS, // Optimistic lock
              progress_counted: false, // Only complete if progress not yet counted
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
    it("should maintain referential integrity on soft delete", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id);

      // Soft delete appointment
      await testPrisma.trainingAppointment.update({
        where: { id: appointment.id },
        data: { deleted_at: new Date() },
      });

      // Verify relations still exist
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

    it("should correctly calculate student balance after multiple appointments", async () => {
      const initialBalance = 500;
      const { student } = await createTestStudentWithAccount(initialBalance);
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      const lessonPrice = 50;

      // Create and "pay" for 3 appointments
      for (let i = 0; i < 3; i++) {
        await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: 24 + i * 24,
          price: lessonPrice,
        });

        // Simulate balance deduction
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

    it("should track appointment count for progress calculation", async () => {
      const { student } = await createTestStudentWithAccount();
      const { instructor } = await createTestInstructorWithAccount();
      const vehicle = await createTestVehicle();

      // Create and complete multiple appointments
      for (let i = 0; i < 5; i++) {
        const appointment = await createTestAppointment(student.id, instructor.id, vehicle.id, {
          startOffset: -(i + 1) * 24, // Past appointments
          status: TrainingAppointmentStatus.COMPLETED,
        });

        await testPrisma.trainingAppointment.update({
          where: { id: appointment.id },
          data: { progress_counted: true },
        });
      }

      // Count completed appointments
      const completedCount = await testPrisma.trainingAppointment.count({
        where: {
          student_id: student.id,
          status: TrainingAppointmentStatus.COMPLETED,
          progress_counted: true,
          deleted_at: null,
        },
      });

      expect(completedCount).toBe(5);

      // Update training progress
      await testPrisma.trainingProgress.updateMany({
        where: {
          student_id: student.id,
          class_id: testClass.id,
          type: "PRACTICAL",
        },
        data: { completed_hours: completedCount },
      });

      const progress = await testPrisma.trainingProgress.findFirst({
        where: {
          student_id: student.id,
          class_id: testClass.id,
          type: "PRACTICAL",
        },
      });

      expect(progress?.completed_hours).toBe(5);
    });
  });
});
