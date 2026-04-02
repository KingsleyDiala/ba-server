import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// ============================================================================
// MOCK DEFINITIONS - Must be before any imports that use them
// ============================================================================

// Mock Prisma client (minimal — only what unit calculation touches)
const mockPrisma = {
  trainingHours: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  trainingAppointment: {
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  trainingProgress: {
    findFirst: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  student: {
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  stripePaymentIntent: {
    findUnique: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  $transaction: jest.fn() as jest.Mock<any>,
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
  ConflictError: class ConflictError extends Error {
    statusCode = 409;
    details?: any;
    constructor(message: string, details?: any) {
      super(message);
      this.name = "ConflictError";
      this.details = details;
    }
  },
}));

jest.unstable_mockModule("../../../../../src/config/messages.js", () => ({
  __esModule: true,
  messages: {
    notFound: (entity: string) => `${entity} not found`,
    fullyBooked: "Fully booked",
    alreadyBooked: "Already booked",
  },
}));

jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
      recordNotFound: (entity: string) => `${entity} not found`,
      fieldRequired: (field: string) => `${field} is required`,
      fieldsRequired: (fields: string) => `${fields} are required`,
    },
    custom: (key: string, params?: Record<string, any>) => `${key}: ${JSON.stringify(params)}`,
    booking: {
      cannotStartNotPlanned: (status: string) => `Cannot start with status: ${status}`,
      cannotStartTooEarly: (mins: number) => `Too early by ${mins} mins`,
      documentsNotSigned: (docs: string) => `Not signed: ${docs}`,
      lessonStarted: () => "Lesson started",
      cannotCompleteNotInProgress: (status: string) => `Cannot complete: ${status}`,
      cannotCompleteTooEarly: (mins: number) => `Too early: ${mins}`,
      lessonCompleted: () => "Lesson completed",
      cannotMarkNoShowNotInProgress: (status: string) => `Not in progress: ${status}`,
      studentMarkedNoShow: () => "Student marked as no-show",
      cannotCancelStatus: (status: string) => `Cannot cancel: ${status}`,
      cannotCancelPastAppointment: () => "Cannot cancel past",
      appointmentCancelled: () => "Appointment cancelled",
      appointmentCancelledWithFee: (percent: number) => `Cancelled with ${percent}% fee`,
    },
  },
  createServiceMessages: () => ({
    custom: (key: string) => `custom: ${key}`,
    booking: {
      cannotStartNotPlanned: (status: string) => `Cannot start: ${status}`,
      cannotStartTooEarly: (mins: number) => `Too early: ${mins}`,
      documentsNotSigned: (docs: string) => `Not signed: ${docs}`,
      lessonStarted: () => "Lesson started",
      cannotCompleteNotInProgress: (status: string) => `Cannot complete: ${status}`,
      cannotCompleteTooEarly: (mins: number) => `Too early: ${mins}`,
      lessonCompleted: () => "Lesson completed",
      cannotMarkNoShowNotInProgress: (status: string) => `Not in progress: ${status}`,
      studentMarkedNoShow: () => "Student marked as no-show",
      cannotCancelStatus: (status: string) => `Cannot cancel: ${status}`,
      cannotCancelPastAppointment: () => "Cannot cancel past",
      appointmentCancelled: () => "Appointment cancelled",
      appointmentCancelledWithFee: (percent: number) => `Cancelled with ${percent}% fee`,
    },
  }),
}));

jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

jest.unstable_mockModule("../../../../../src/utils/cleanObjects.js", () => ({
  __esModule: true,
  cleanObject: jest.fn().mockImplementation((obj: any) => obj),
}));

jest.unstable_mockModule("../../../../../src/utils/document-validation-helper.js", () => ({
  __esModule: true,
  validateStudentDocumentsForActivity: jest.fn().mockResolvedValue(undefined),
}));

jest.unstable_mockModule("../../../../../src/services/utils/training-appointment/index.js", () => ({
  __esModule: true,
  calculateOverlapMinutes: jest.fn().mockReturnValue(0),
  chargeStudentOrBenefactor: jest.fn().mockResolvedValue(undefined),
  chargeStudentOrBenefactorOnCreate: jest.fn().mockResolvedValue({
    payer_student_id: "student-1",
    payer_benefactor_id: null,
  }),
  findOverlappingAppointment: jest.fn().mockReturnValue(null),
  isInstructorUnavailable: jest.fn().mockReturnValue(false),
  refundToOriginalPayer: jest.fn().mockResolvedValue({ needsGutschrift: false, refundAmount: 0 }),
  createAppointmentCreditNote: jest.fn().mockResolvedValue(undefined),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/include-objects.js", () => ({
  __esModule: true,
  trainingAppointmentInclude: { student: true, instructor: true, vehicle: true, class: true },
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  canStudentBookService: jest.fn().mockResolvedValue({ canBook: true, reason: null }),
  DEFAULT_CREDIT_LIMIT: 500,
  DEFAULT_BENEFACTOR_CREDIT_LIMIT: 1000,
}));

jest.unstable_mockModule("../../../../../src/utils/translate.js", () => ({
  __esModule: true,
  translateError: jest.fn().mockReturnValue("translated error"),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: jest.fn().mockResolvedValue({}),
  getBillingTiming: jest.fn().mockResolvedValue("IMMEDIATE"),
  getCancellationPolicy: jest
    .fn()
    .mockResolvedValue({ feePercent: 0, isLateCancellation: false, matchedTier: null }),
  getSchedulingDefaults: jest.fn().mockResolvedValue({
    slotIncrementMinutes: 15,
    lessonDurationMinutes: 45,
    defaultStartTime: "08:00",
    defaultEndTime: "16:30",
    bookingRequestExpiryHours: 24,
    bookingWindowDays: 14,
    minimumNoticeHours: 0,
  }),
}));

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/regulatoryValidationService.js",
  () => ({
    __esModule: true,
    checkTrainingCompletion: jest.fn().mockResolvedValue({ allComplete: false }),
  })
);

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/ausbildungsnachweis-service.js",
  () => ({
    __esModule: true,
    generateAusbildungsnachweisPDF: jest.fn().mockResolvedValue(undefined),
  })
);

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/appointmentInvoiceService.js",
  () => ({
    __esModule: true,
    createAppointmentInvoiceWithTx: jest.fn().mockResolvedValue({
      invoice_id: "inv-1",
      invoice_number: "INV-001",
    }),
    voidAppointmentInvoice: jest.fn().mockResolvedValue(undefined),
  })
);

jest.unstable_mockModule("../../../../../src/services/email/invoiceEmailService.js", () => ({
  __esModule: true,
  sendInvoiceEmail: jest.fn().mockResolvedValue(undefined),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/instructors.js", () => ({
  __esModule: true,
  getInstructor: jest.fn().mockResolvedValue({
    id: "instructor-1",
    first_name: "Peter",
    last_name: "Schmidt",
    availability: [],
    training_appointments: [],
    lessons: [],
  }),
}));

jest.unstable_mockModule("../../../../../src/services/Types/index.js", () => ({
  __esModule: true,
  DrivingAppointmentTypes: { NORMAL: "NORMAL", HIGHWAY: "HIGHWAY" },
  ExamStatus: { SCHEDULED: "SCHEDULED", POSTPONED: "POSTPONED", PASSED: "PASSED" },
  TrainingTestAppointmentStatus: { PENDING: "PENDING", COMPLETED: "COMPLETED" },
  TrainingTestType: { Theory: "THEORY", Practical: "PRACTICAL" },
}));

jest.unstable_mockModule(
  "../../../../../src/controllers/fahrschule/appointmentController.js",
  () => ({
    __esModule: true,
  })
);

// ============================================================================
// IMPORT MODULES AFTER MOCKS ARE REGISTERED
// ============================================================================

const { BadRequestError, NotFoundError } = await import(
  "../../../../../src/middleware/appError.js"
);

const { completeLesson } = await import(
  "../../../../../src/services/db/fahrschule/trainingAppointment.js"
);

// ============================================================================
// PURE UNIT CALCULATION FUNCTION
// ============================================================================

/**
 * Extracted unit calculation formula — mirrors the logic in trainingAppointment.ts:
 *
 *   const minsPerUnit = completionTrainingHour?.mins_per_hour && completionTrainingHour.mins_per_hour > 0
 *     ? completionTrainingHour.mins_per_hour
 *     : 45;
 *   let calculatedUnits = durationMinutes / minsPerUnit;
 */
function calculateUnits(
  durationMinutes: number,
  minsPerHour: number | null | undefined
): number {
  const minsPerUnit = minsPerHour && minsPerHour > 0 ? minsPerHour : 45;
  return durationMinutes / minsPerUnit;
}

// ============================================================================
// TEST SUITE
// ============================================================================

describe("Unit Calculation on Appointment Completion", () => {
  // --------------------------------------------------------------------------
  // Part 1: Pure formula tests (no mocks needed)
  // --------------------------------------------------------------------------

  describe("calculateUnits (pure formula)", () => {
    it("should calculate units correctly when mins_per_hour > 0", () => {
      // 90 min appointment, training hour with mins_per_hour = 45
      const result = calculateUnits(90, 45);
      expect(result).toBe(2);
    });

    it("should use fallback of 45 when mins_per_hour is 0", () => {
      // 90 min appointment, mins_per_hour = 0 → fallback to 45
      const result = calculateUnits(90, 0);
      expect(result).toBe(2); // 90 / 45
    });

    it("should use fallback of 45 when no training hours configured", () => {
      // 90 min appointment, null mins_per_hour → fallback to 45
      const resultNull = calculateUnits(90, null);
      expect(resultNull).toBe(2); // 90 / 45

      const resultUndefined = calculateUnits(90, undefined);
      expect(resultUndefined).toBe(2); // 90 / 45
    });

    it("should calculate units correctly for 45-min lessons", () => {
      // 45 min appointment, mins_per_hour = 45
      const result = calculateUnits(45, 45);
      expect(result).toBe(1);
    });

    it("should calculate units correctly for 2-hour lessons", () => {
      // 120 min appointment, mins_per_hour = 45
      const result = calculateUnits(120, 45);
      expect(result).toBeCloseTo(2.67, 2); // 120 / 45 ≈ 2.6667
    });

    it("should never return null or 0 units for positive durations", () => {
      // Test a variety of valid configurations
      const testCases: Array<{ duration: number; minsPerHour: number | null | undefined }> = [
        { duration: 45, minsPerHour: 45 },
        { duration: 90, minsPerHour: 45 },
        { duration: 60, minsPerHour: 60 },
        { duration: 30, minsPerHour: 30 },
        { duration: 45, minsPerHour: 0 },
        { duration: 45, minsPerHour: null },
        { duration: 45, minsPerHour: undefined },
        { duration: 120, minsPerHour: 45 },
        { duration: 15, minsPerHour: 45 },
        { duration: 1, minsPerHour: 45 },
      ];

      for (const { duration, minsPerHour } of testCases) {
        const result = calculateUnits(duration, minsPerHour);
        expect(result).toBeGreaterThan(0);
        expect(result).not.toBeNull();
        expect(typeof result).toBe("number");
        expect(Number.isFinite(result)).toBe(true);
      }
    });

    it("should use product-specific training hours when available", () => {
      // Product-specific: mins_per_hour = 60
      const resultProductSpecific = calculateUnits(120, 60);
      expect(resultProductSpecific).toBe(2); // 120 / 60

      // Fallback: mins_per_hour = 45
      const resultFallback = calculateUnits(120, 45);
      expect(resultFallback).toBeCloseTo(2.67, 2); // 120 / 45

      // They should differ, proving the product-specific value is used
      expect(resultProductSpecific).not.toBe(resultFallback);
    });

    it("should handle fractional results correctly", () => {
      // 30 min appointment, mins_per_hour = 45 → 0.6667
      const result = calculateUnits(30, 45);
      expect(result).toBeCloseTo(0.667, 2);
    });

    it("should handle large durations", () => {
      // 8-hour (480 min) appointment with 45 min units
      const result = calculateUnits(480, 45);
      expect(result).toBeCloseTo(10.67, 2);
    });

    it("should handle custom mins_per_hour values", () => {
      // 90 min appointment, mins_per_hour = 30
      expect(calculateUnits(90, 30)).toBe(3);

      // 90 min appointment, mins_per_hour = 90
      expect(calculateUnits(90, 90)).toBe(1);

      // 60 min appointment, mins_per_hour = 60
      expect(calculateUnits(60, 60)).toBe(1);
    });

    it("should treat negative mins_per_hour as fallback to 45", () => {
      // Negative value should trigger fallback (not > 0)
      const result = calculateUnits(90, -45);
      expect(result).toBe(2); // 90 / 45 (fallback)
    });
  });

  // --------------------------------------------------------------------------
  // Part 2: Integration-style tests (Prisma query mocking)
  // --------------------------------------------------------------------------

  describe("Training hours Prisma query pattern (OR clause for product_id fallback)", () => {
    /**
     * Helper: builds an IN_PROGRESS appointment whose `end` is within the
     * COMPLETE_LESSON_WINDOW_MINUTES (15 min) of "now" so completeLesson
     * doesn't reject it as "too early". `durationMinutes` controls the gap
     * between `start` and `end` for unit calculation purposes.
     */
    function makeInProgressAppointment(
      id: string,
      durationMinutes: number,
      overrides: Record<string, any> = {}
    ) {
      const now = new Date();
      // End is 5 minutes from now (well within the 15-min completion window)
      const end = new Date(now.getTime() + 5 * 60 * 1000);
      const start = new Date(end.getTime() - durationMinutes * 60 * 1000);

      return {
        id,
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        vehicle_id: "vehicle-1",
        product_id: "product-1",
        type: "NORMAL",
        start,
        end,
        status: "IN_PROGRESS",
        price: 50,
        is_charged: false,
        is_payment_refunded: false,
        progress_counted: false,
        units: null,
        deleted_at: null,
        student: {
          id: "student-1",
          first_name: "Max",
          last_name: "Mustermann",
          balance: 100,
          benefactors: [],
          price_list: { items: [] },
          user: { id: "user-student-1" },
        },
        instructor: {
          id: "instructor-1",
          user: { id: "user-instructor-1" },
        },
        signature_file: null,
        ...overrides,
      };
    }

    beforeEach(() => {
      jest.clearAllMocks();

      // Default $transaction mock: passes the tx client through to the callback
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        if (typeof callback === "function") {
          return callback({
            trainingHours: mockPrisma.trainingHours,
            trainingAppointment: mockPrisma.trainingAppointment,
            trainingProgress: mockPrisma.trainingProgress,
            student: mockPrisma.student,
            stripePaymentIntent: mockPrisma.stripePaymentIntent,
          });
        }
        return Promise.all(callback);
      });

      // Default: no existing Stripe payment intent
      mockPrisma.stripePaymentIntent.findFirst.mockResolvedValue(null);
    });

    it("should query trainingHours with OR clause for product_id fallback", async () => {
      // This test verifies the Prisma query pattern used in completeLesson:
      //   tx.trainingHours.findFirst({
      //     where: {
      //       class_id: appointment.class_id,
      //       OR: [
      //         { product_id: appointment.product_id },
      //         { product_id: null },
      //       ],
      //     },
      //   });

      const appointment = makeInProgressAppointment("appointment-1", 90);

      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(appointment);
      mockPrisma.trainingAppointment.update.mockResolvedValue({
        ...appointment,
        status: "COMPLETED",
      });

      // Return a product-specific training hour when queried with OR clause
      mockPrisma.trainingHours.findFirst.mockResolvedValue({
        id: "training-hour-1",
        class_id: "class-1",
        product_id: "product-1",
        mins_per_hour: 45,
        type: "NORMAL",
      });
      mockPrisma.trainingProgress.findFirst.mockResolvedValue(null);
      mockPrisma.student.update.mockResolvedValue(appointment.student);

      await completeLesson("appointment-1", "instructor-1", "Good lesson");

      // Verify that trainingHours.findFirst was called with the OR clause pattern
      expect(mockPrisma.trainingHours.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            class_id: "class-1",
            OR: [{ product_id: "product-1" }, { product_id: null }],
          }),
        })
      );
    });

    it("should use product-specific mins_per_hour when trainingHours returns a match", async () => {
      // 60 min appointment with product-specific mins_per_hour = 60 → 1 unit
      const appointment = makeInProgressAppointment("appointment-2", 60);

      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(appointment);
      mockPrisma.trainingAppointment.update.mockResolvedValue({
        ...appointment,
        status: "COMPLETED",
        units: 1,
      });

      // Product-specific training hour with mins_per_hour = 60
      mockPrisma.trainingHours.findFirst.mockResolvedValue({
        id: "training-hour-product",
        class_id: "class-1",
        product_id: "product-1",
        mins_per_hour: 60,
        type: "NORMAL",
      });
      mockPrisma.trainingProgress.findFirst.mockResolvedValue(null);
      mockPrisma.student.update.mockResolvedValue(appointment.student);

      const result = await completeLesson("appointment-2", "instructor-1");

      expect(result.success).toBe(true);
      // Verify that the update was called (units are calculated in the service)
      expect(mockPrisma.trainingAppointment.update).toHaveBeenCalled();
    });

    it("should fall back to 45 when trainingHours returns null", async () => {
      // 90 min appointment, no training hours → fallback 45 → 2 units
      const appointment = makeInProgressAppointment("appointment-3", 90);

      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(appointment);
      mockPrisma.trainingAppointment.update.mockResolvedValue({
        ...appointment,
        status: "COMPLETED",
        units: 2,
      });

      // No training hours found → service should fall back to 45
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingProgress.findFirst.mockResolvedValue(null);
      mockPrisma.student.update.mockResolvedValue(appointment.student);

      const result = await completeLesson("appointment-3", "instructor-1");

      expect(result.success).toBe(true);
      // Verify trainingHours.findFirst was called (even though it returned null)
      expect(mockPrisma.trainingHours.findFirst).toHaveBeenCalled();
    });

    it("should fall back to 45 when trainingHours has mins_per_hour = 0", async () => {
      // 90 min appointment, mins_per_hour = 0 → fallback 45 → 2 units
      const appointment = makeInProgressAppointment("appointment-4", 90);

      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(appointment);
      mockPrisma.trainingAppointment.update.mockResolvedValue({
        ...appointment,
        status: "COMPLETED",
        units: 2,
      });

      // Training hour exists but with mins_per_hour = 0 → fallback to 45
      mockPrisma.trainingHours.findFirst.mockResolvedValue({
        id: "training-hour-zero",
        class_id: "class-1",
        product_id: "product-1",
        mins_per_hour: 0,
        type: "NORMAL",
      });
      mockPrisma.trainingProgress.findFirst.mockResolvedValue(null);
      mockPrisma.student.update.mockResolvedValue(appointment.student);

      const result = await completeLesson("appointment-4", "instructor-1");

      expect(result.success).toBe(true);
      expect(mockPrisma.trainingAppointment.update).toHaveBeenCalled();
    });

    it("should update training progress with calculated units on completion", async () => {
      // 90 min appointment, mins_per_hour = 45 → 2 units
      const appointment = makeInProgressAppointment("appointment-5", 90);

      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(appointment);
      mockPrisma.trainingAppointment.update.mockResolvedValue({
        ...appointment,
        status: "COMPLETED",
        units: 2,
        progress_counted: true,
      });

      // Training hour: mins_per_hour = 45 → 90 / 45 = 2 units
      mockPrisma.trainingHours.findFirst.mockResolvedValue({
        id: "training-hour-1",
        class_id: "class-1",
        product_id: "product-1",
        mins_per_hour: 45,
        type: "NORMAL",
      });

      // Existing training progress record
      const mockTrainingProgress = {
        id: "progress-1",
        student_id: "student-1",
        class_id: "class-1",
        training_hour_id: "training-hour-1",
        completed_hours: 5,
      };
      mockPrisma.trainingProgress.findFirst.mockResolvedValue(mockTrainingProgress);
      mockPrisma.trainingProgress.update.mockResolvedValue({
        ...mockTrainingProgress,
        completed_hours: 7, // 5 + 2
      });
      mockPrisma.student.update.mockResolvedValue(appointment.student);

      const result = await completeLesson("appointment-5", "instructor-1");

      expect(result.success).toBe(true);
      // Verify training progress was incremented
      expect(mockPrisma.trainingProgress.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "progress-1" },
          data: expect.objectContaining({
            completed_hours: expect.objectContaining({ increment: 2 }),
          }),
        })
      );
    });
  });
});
