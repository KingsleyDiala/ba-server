/**
 * Integration Tests: Student Booking Flow
 *
 * Tests the complete booking workflow from request creation to appointment
 * and invoice generation. Verifies multiple services working together:
 * - BookingRequest service
 * - TrainingAppointment creation
 * - Invoice generation
 * - Notification triggers
 * - Database state changes
 */

import { jest, describe, it, expect, beforeAll, beforeEach, afterEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// ============= Mock Setup =============

// Helper to create a mock Decimal-like object
function mockDecimal(value: number) {
  return {
    toNumber: () => value,
    toString: () => value.toString(),
    greaterThan: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return value > otherValue;
    },
    lessThan: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return value < otherValue;
    },
    equals: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return value === otherValue;
    },
    dividedBy: (other: number) => mockDecimal(value / other),
    times: (other: number) => mockDecimal(value * other),
    plus: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return mockDecimal(value + otherValue);
    },
    minus: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return mockDecimal(value - otherValue);
    },
    negated: () => mockDecimal(-value),
    isZero: () => value === 0,
    isNegative: () => value < 0,
    isPositive: () => value > 0,
    abs: () => mockDecimal(Math.abs(value)),
  };
}

// Track created entities for verification
let createdEntities: {
  bookingRequests: any[];
  appointments: any[];
  invoices: any[];
  notifications: any[];
  creditTransactions: any[];
};

// Mock Prisma client with entity tracking
jest.unstable_mockModule("../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    bookingRequest: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
    },
    trainingAppointment: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    trainingInvoice: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    invoice_line_items: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    invoiceAuditLog: {
      create: jest.fn(),
    },
    student: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    creditTransaction: {
      create: jest.fn(),
    },
    notification: {
      create: jest.fn(),
    },
    account: {
      findFirst: jest.fn(),
    },
    instructorBookingSettings: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    drivingInstructor: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
    },
    vehicle: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    trainingHours: {
      findFirst: jest.fn(),
    },
    priceListEntryType: {
      findUnique: jest.fn(),
    },
    class: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

// Mock external services
jest.unstable_mockModule("../../src/services/db/fahrschule/instructorBookingSettings.js", () => ({
  __esModule: true,
  getOrCreateSettings: jest.fn(),
}));

jest.unstable_mockModule("../../src/services/utils/training-appointment/index.js", () => ({
  __esModule: true,
  chargeStudentOrBenefactorOnCreate: jest.fn().mockResolvedValue({
    payer_student_id: "student-1",
    payer_benefactor_id: null,
  }),
}));

jest.unstable_mockModule("../../src/services/db/fahrschule/availabilityOverride.js", () => ({
  __esModule: true,
  getLessonTypeRestrictions: jest.fn().mockResolvedValue([]),
  getScheduleAdjustments: jest.fn().mockResolvedValue([]),
}));

jest.unstable_mockModule("../../src/utils/document-validation-helper.js", () => ({
  __esModule: true,
  validateStudentDocumentsForActivity: jest.fn().mockResolvedValue(undefined),
}));

jest.unstable_mockModule("../../src/services/db/fahrschule/appointmentConflict.js", () => ({
  __esModule: true,
  checkAppointmentConflicts: jest.fn().mockResolvedValue({ hasConflict: false, conflicts: [] }),
  checkVehicleBelongsToInstructor: jest.fn().mockResolvedValue(true),
  isVehicleAvailable: jest.fn().mockResolvedValue(true),
}));

jest.unstable_mockModule("../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getBillingTiming: jest.fn().mockResolvedValue("IMMEDIATE"),
  getCancellationPolicy: jest.fn().mockResolvedValue({
    feePercent: 100,
    isLateCancellation: true,
    matchedTier: { hours_before: 24, fee_percent: 100 },
  }),
}));

jest.unstable_mockModule("../../src/services/push-notification-service.js", () => ({
  __esModule: true,
  sendPushNotification: jest.fn().mockResolvedValue(undefined),
  notificationTemplates: {
    getBookingRequestApprovedTemplate: jest.fn().mockReturnValue({ title: "Approved", body: "Your booking was approved" }),
    getBookingRequestDeclinedTemplate: jest.fn().mockReturnValue({ title: "Declined", body: "Your booking was declined" }),
    getBookingRequestCreatedTemplate: jest.fn().mockReturnValue({ title: "New Request", body: "New booking request" }),
    getBookingRequestCancelledTemplate: jest.fn().mockReturnValue({ title: "Cancelled", body: "Booking cancelled" }),
  },
}));

jest.unstable_mockModule("../../src/services/notification-service.js", () => ({
  __esModule: true,
  createNotification: jest.fn().mockResolvedValue({ id: "notification-1" }),
  createBookingApprovedNotification: jest.fn().mockResolvedValue({ id: "notification-1" }),
  createBookingCancelledNotification: jest.fn().mockResolvedValue({ id: "notification-1" }),
  fireWebPushIfEnabled: jest.fn().mockResolvedValue(undefined),
}));

jest.unstable_mockModule("../../src/services/db/fahrschule/appointmentInvoiceService.js", () => ({
  __esModule: true,
  createAppointmentInvoice: jest.fn().mockResolvedValue({
    invoice_id: "invoice-1",
    invoice_number: "VZ-2025-00001",
    status: "DRAFT",
    email_sent: false,
    total_amount: mockDecimal(59.5),
  }),
  createAppointmentInvoiceWithTx: jest.fn().mockResolvedValue({
    invoice_id: "invoice-1",
    invoice_number: "VZ-2025-00001",
    status: "DRAFT",
    email_sent: false,
    total_amount: mockDecimal(59.5),
  }),
  voidAppointmentInvoice: jest.fn().mockResolvedValue(undefined),
  processAppointmentCancellationRefund: jest.fn().mockResolvedValue({
    refundAmount: 0,
    creditNoteId: undefined,
  }),
}));

jest.unstable_mockModule("../../src/services/email/appointmentEmailService.js", () => ({
  __esModule: true,
  sendAppointmentConfirmationEmail: jest.fn().mockResolvedValue(undefined),
}));

// ============= Test Suite =============

describe("Student Booking Flow Integration Tests", () => {
  let bookingRequestService: typeof import("../../src/services/db/fahrschule/bookingRequest.js");
  let prisma: any;
  let getOrCreateSettings: jest.Mock<any>;
  let validateStudentDocumentsForActivity: jest.Mock<any>;
  let checkAppointmentConflicts: jest.Mock<any>;
  let sendPushNotification: jest.Mock<any>;
  let createNotification: jest.Mock<any>;
  let createAppointmentInvoice: jest.Mock<any>;
  let createAppointmentInvoiceWithTx: jest.Mock<any>;
  let getBillingTiming: jest.Mock<any>;
  let sendAppointmentConfirmationEmail: jest.Mock<any>;

  // Common test data
  const mockInstructor = {
    id: "instructor-1",
    first_name: "Hans",
    last_name: "Fahrer",
    email: "hans@fahrschule.de",
  };

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    telephone: "+49301234567",
    balance: mockDecimal(500),
    benefactors: [],
    branch: { payment_timing: "IMMEDIATE" },
  };

  const mockClass = {
    id: "class-b",
    name: "Klasse B",
  };

  const mockProduct = {
    id: "product-1",
    name: "Normalfahrt",
    category: "DRIVING",
  };

  const mockVehicle = {
    id: "vehicle-1",
    name: "VW Golf",
    license_plate: "B-FS 123",
  };

  const mockSettings = {
    id: "settings-1",
    instructor_id: "instructor-1",
    auto_approve: false,
    request_expiry_hours: 24,
    booking_window_days: 14,
    min_notice_hours: 2,
  };

  beforeAll(async () => {
    prisma = (await import("../../src/prismaClient.js")).default;

    const settingsModule = await import(
      "../../src/services/db/fahrschule/instructorBookingSettings.js"
    );
    getOrCreateSettings = settingsModule.getOrCreateSettings as jest.Mock<any>;

    const documentValidationModule = await import(
      "../../src/utils/document-validation-helper.js"
    );
    validateStudentDocumentsForActivity =
      documentValidationModule.validateStudentDocumentsForActivity as jest.Mock<any>;

    const appointmentConflictModule = await import(
      "../../src/services/db/fahrschule/appointmentConflict.js"
    );
    checkAppointmentConflicts =
      appointmentConflictModule.checkAppointmentConflicts as jest.Mock<any>;

    const pushModule = await import("../../src/services/push-notification-service.js");
    sendPushNotification = pushModule.sendPushNotification as jest.Mock<any>;

    const notificationModule = await import("../../src/services/notification-service.js");
    createNotification = notificationModule.createNotification as jest.Mock<any>;

    const invoiceModule = await import(
      "../../src/services/db/fahrschule/appointmentInvoiceService.js"
    );
    createAppointmentInvoice = invoiceModule.createAppointmentInvoice as jest.Mock<any>;
    createAppointmentInvoiceWithTx = invoiceModule.createAppointmentInvoiceWithTx as jest.Mock<any>;

    const companySettingsModule = await import(
      "../../src/services/db/fahrschule/companySettings.js"
    );
    getBillingTiming = companySettingsModule.getBillingTiming as jest.Mock<any>;

    const emailModule = await import("../../src/services/email/appointmentEmailService.js");
    sendAppointmentConfirmationEmail = emailModule.sendAppointmentConfirmationEmail as jest.Mock<any>;

    bookingRequestService = await import(
      "../../src/services/db/fahrschule/bookingRequest.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset entity tracking
    createdEntities = {
      bookingRequests: [],
      appointments: [],
      invoices: [],
      notifications: [],
      creditTransactions: [],
    };

    // Default mock setups
    getOrCreateSettings.mockResolvedValue(mockSettings);
    validateStudentDocumentsForActivity.mockResolvedValue(undefined);
    checkAppointmentConflicts.mockResolvedValue({ hasConflict: false, conflicts: [] });
    getBillingTiming.mockResolvedValue("IMMEDIATE");

    // Default Prisma mocks
    prisma.trainingHours.findFirst.mockResolvedValue({ id: "th-1", class_id: "class-b", product_id: "product-1", mins_per_hour: 45 });
    prisma.account.findFirst.mockResolvedValue({ id: "account-1" });
    prisma.drivingInstructor.findFirst.mockResolvedValue(mockInstructor);
    prisma.priceListEntryType.findUnique.mockResolvedValue(mockProduct);

    // Setup transaction mock to execute callback
    prisma.$transaction.mockImplementation(async (callbackOrPromises: any) => {
      if (typeof callbackOrPromises === "function") {
        // Transaction with callback - create a mock transaction client that uses the same mocks
        const txClient = {
          bookingRequest: prisma.bookingRequest,
          trainingAppointment: prisma.trainingAppointment,
          trainingInvoice: prisma.trainingInvoice,
          invoice_line_items: prisma.invoice_line_items,
          invoiceAuditLog: prisma.invoiceAuditLog,
          student: prisma.student,
          creditTransaction: prisma.creditTransaction,
          notification: prisma.notification,
          vehicle: prisma.vehicle,
          trainingHours: prisma.trainingHours,
          priceListEntryType: prisma.priceListEntryType,
          drivingInstructor: prisma.drivingInstructor,
          class: prisma.class,
        };
        return callbackOrPromises(txClient);
      }
      // Array of promises - resolve all
      return Promise.all(callbackOrPromises);
    });
  });

  // ============= Complete Booking Flow Tests =============

  describe("Complete Booking Flow: Student Request to Appointment", () => {
    it("should complete full flow: create request -> approve -> create appointment -> generate invoice", async () => {
      // Test data
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const tomorrowEnd = new Date(tomorrow.getTime() + 45 * 60 * 1000);

      const bookingRequestData = {
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-b",
        product_id: "product-1",
        lesson_type: "NORMAL",
        requested_start: tomorrow,
        requested_end: tomorrowEnd,
        price: mockDecimal(50),
      };

      // Step 1: Create booking request
      const pendingRequest = {
        id: "request-1",
        ...bookingRequestData,
        status: "PENDING",
        initiated_by: "STUDENT",
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
        student: mockStudent,
        instructor: mockInstructor,
        class: mockClass,
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.bookingRequest.create.mockResolvedValue(pendingRequest);

      const createdRequest = await bookingRequestService.createBookingRequest(bookingRequestData);

      expect(createdRequest.status).toBe("PENDING");
      expect(prisma.bookingRequest.create).toHaveBeenCalled();
      expect(validateStudentDocumentsForActivity).toHaveBeenCalledWith("student-1", "lesson");

      // Step 2: Instructor approves the request
      const approvedRequest = {
        ...pendingRequest,
        status: "APPROVED",
        responded_at: new Date(),
        appointment_id: "appointment-1",
      };

      const createdAppointment = {
        id: "appointment-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-b",
        start: tomorrow,
        end: tomorrowEnd,
        type: "NORMAL",
        status: "PLANNED",
        price: mockDecimal(50),
      };

      prisma.bookingRequest.findFirst.mockResolvedValue({
        ...pendingRequest,
        student: { ...mockStudent, benefactors: [] },
      });
      prisma.trainingAppointment.create.mockResolvedValue(createdAppointment);
      prisma.bookingRequest.update.mockResolvedValue(approvedRequest);
      prisma.trainingAppointment.findMany.mockResolvedValue([]);

      const result = await bookingRequestService.approveBookingRequest(
        "request-1",
        "instructor-1",
        { vehicle_id: "vehicle-1" }
      );

      // Verify appointment was created
      expect(result.status).toBe("APPROVED");
      expect(prisma.trainingAppointment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            student_id: "student-1",
            instructor_id: "instructor-1",
            vehicle_id: "vehicle-1",
          }),
        })
      );

      // Verify invoice was generated within transaction
      // Note: createAppointmentInvoiceWithTx is called inside the transaction
      expect(createAppointmentInvoiceWithTx).toHaveBeenCalled();

      // Verify email notification was sent
      expect(sendAppointmentConfirmationEmail).toHaveBeenCalled();
    });

    it("should handle auto-approval flow when instructor settings enable it", async () => {
      // Enable auto-approve
      getOrCreateSettings.mockResolvedValue({ ...mockSettings, auto_approve: true });

      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const tomorrowEnd = new Date(tomorrow.getTime() + 45 * 60 * 1000);

      // Use THEORY lesson which doesn't require vehicle
      const bookingRequestData = {
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-b",
        product_id: "product-1",
        lesson_type: "THEORY",
        requested_start: tomorrow,
        requested_end: tomorrowEnd,
        price: mockDecimal(50),
      };

      const pendingRequest = {
        id: "request-1",
        ...bookingRequestData,
        status: "PENDING",
        initiated_by: "STUDENT",
        student: mockStudent,
        instructor: mockInstructor,
        class: mockClass,
      };

      const approvedRequest = {
        ...pendingRequest,
        status: "APPROVED",
      };

      prisma.bookingRequest.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...pendingRequest, student: { ...mockStudent, benefactors: [] } });
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findMany.mockResolvedValue([]);
      prisma.bookingRequest.create.mockResolvedValue(pendingRequest);
      prisma.trainingAppointment.create.mockResolvedValue({ id: "appointment-1" });
      prisma.bookingRequest.update.mockResolvedValue(approvedRequest);

      const result = await bookingRequestService.createBookingRequest(bookingRequestData);

      expect(result.status).toBe("APPROVED");
    });

    it("should reject booking when student has scheduling conflict", async () => {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const tomorrowEnd = new Date(tomorrow.getTime() + 45 * 60 * 1000);

      const bookingRequestData = {
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-b",
        lesson_type: "NORMAL",
        requested_start: tomorrow,
        requested_end: tomorrowEnd,
        price: mockDecimal(50),
      };

      // No instructor conflicts
      prisma.bookingRequest.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);

      // But student has a conflict
      checkAppointmentConflicts.mockResolvedValue({
        hasConflict: true,
        conflicts: [
          {
            type: "student",
            appointmentId: "existing-appointment",
            start: tomorrow,
            end: tomorrowEnd,
            description: "Student has existing appointment",
          },
        ],
      });

      await expect(
        bookingRequestService.createBookingRequest(bookingRequestData)
      ).rejects.toThrow();
    });

    it("should block booking when student has unsigned documents", async () => {
      const { BadRequestError } = await import("../../src/middleware/appError.js");
      validateStudentDocumentsForActivity.mockRejectedValue(
        new BadRequestError("Documents must be signed first: Training Contract")
      );

      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const tomorrowEnd = new Date(tomorrow.getTime() + 45 * 60 * 1000);

      const bookingRequestData = {
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-b",
        lesson_type: "NORMAL",
        requested_start: tomorrow,
        requested_end: tomorrowEnd,
        price: mockDecimal(50),
      };

      await expect(
        bookingRequestService.createBookingRequest(bookingRequestData)
      ).rejects.toThrow(/documents/i);

      // Verify no booking request was created
      expect(prisma.bookingRequest.create).not.toHaveBeenCalled();
    });
  });

  // ============= Request Rejection Flow =============

  describe("Booking Request Rejection Flow", () => {
    it("should properly reject a booking request with reason", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        status: "PENDING",
        initiated_by: "STUDENT",
        instructor: mockInstructor,
        student: mockStudent,
      };

      const rejectedRequest = {
        ...pendingRequest,
        status: "REJECTED",
        rejection_reason_enum: "NOT_AVAILABLE",
        responded_at: new Date(),
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.bookingRequest.update.mockResolvedValue(rejectedRequest);

      const result = await bookingRequestService.rejectBookingRequest("request-1", "instructor-1", {
        rejection_reason_enum: "NOT_AVAILABLE",
      });

      expect(result?.status).toBe("REJECTED");
      expect(result?.rejection_reason_enum).toBe("NOT_AVAILABLE");
    });

    it("should require custom reason when OTHER is selected", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        status: "PENDING",
        initiated_by: "STUDENT",
        instructor: mockInstructor,
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);

      await expect(
        bookingRequestService.rejectBookingRequest("request-1", "instructor-1", {
          rejection_reason_enum: "OTHER",
          rejection_reason: "",
        })
      ).rejects.toThrow(/individueller Grund/i);
    });
  });

  // ============= Request Cancellation Flow =============

  describe("Booking Request Cancellation Flow", () => {
    it("should allow student to cancel pending request", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        status: "PENDING",
        initiated_by: "STUDENT",
        student: { first_name: "Max", last_name: "Mustermann" },
      };

      const cancelledRequest = {
        ...pendingRequest,
        status: "CANCELLED",
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.bookingRequest.update.mockResolvedValue(cancelledRequest);

      const result = await bookingRequestService.cancelBookingRequest("request-1", "student-1");

      expect(result?.status).toBe("CANCELLED");
    });

    it("should not allow cancelling already approved request", async () => {
      // findFirst returns null when request is not PENDING
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      const result = await bookingRequestService.cancelBookingRequest("request-1", "student-1");

      expect(result).toBeNull();
    });
  });

  // ============= Request Expiration Flow =============

  describe("Booking Request Expiration Flow", () => {
    it("should expire pending requests past their expiry time", async () => {
      prisma.bookingRequest.updateMany.mockResolvedValue({ count: 5 });

      const result = await bookingRequestService.expirePendingRequests();

      expect(result).toBe(5);
      expect(prisma.bookingRequest.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PENDING",
            expires_at: { lt: expect.any(Date) },
          }),
          data: expect.objectContaining({
            status: "EXPIRED",
          }),
        })
      );
    });
  });

  // ============= Lesson Offer Flow (Instructor-initiated) =============

  describe("Lesson Offer Flow (Instructor-initiated)", () => {
    it("should create lesson offer and allow student to accept", async () => {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const tomorrowEnd = new Date(tomorrow.getTime() + 45 * 60 * 1000);

      const lessonOfferData = {
        instructor_id: "instructor-1",
        student_id: "student-1",
        class_id: "class-b",
        lesson_type: "THEORY",
        requested_start: tomorrow,
        requested_end: tomorrowEnd,
        price: mockDecimal(50),
      };

      const pendingOffer = {
        id: "offer-1",
        ...lessonOfferData,
        status: "PENDING",
        initiated_by: "INSTRUCTOR",
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findMany.mockResolvedValue([]);
      prisma.drivingInstructor.findFirst.mockResolvedValue(mockInstructor);
      prisma.bookingRequest.create.mockResolvedValue(pendingOffer);

      const result = await bookingRequestService.createLessonOffer(lessonOfferData);

      expect(result.status).toBe("PENDING");
      expect(result.initiated_by).toBe("INSTRUCTOR");
      expect(validateStudentDocumentsForActivity).toHaveBeenCalledWith(
        "student-1",
        "lesson",
        { includeStudentName: true }
      );
    });

    it("should allow instructor to withdraw pending lesson offer", async () => {
      const pendingOffer = {
        id: "offer-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        status: "PENDING",
        initiated_by: "INSTRUCTOR",
        student: mockStudent,
        instructor: mockInstructor,
      };

      const withdrawnOffer = {
        ...pendingOffer,
        status: "CANCELLED",
        rejection_reason: "Vom Fahrlehrer zurückgezogen",
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingOffer);
      prisma.bookingRequest.update.mockResolvedValue(withdrawnOffer);

      const result = await bookingRequestService.withdrawLessonOffer("offer-1", "instructor-1");

      expect(result.status).toBe("CANCELLED");
      expect(result.rejection_reason).toBe("Vom Fahrlehrer zurückgezogen");
    });
  });

  // ============= Reschedule Request Flow =============

  describe("Reschedule Request Flow", () => {
    const mockAppointment = {
      id: "appointment-1",
      instructor_id: "instructor-1",
      student_id: "student-1",
      class_id: "class-b",
      lesson_type: "NORMAL",
      start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      end: new Date(Date.now() + 24 * 60 * 60 * 1000 + 45 * 60 * 1000),
      status: "PLANNED",
      student: { ...mockStudent, account: { id: "account-1" } },
      instructor: mockInstructor,
    };

    it("should create reschedule request and handle approval", async () => {
      const proposedStart = new Date(Date.now() + 48 * 60 * 60 * 1000);
      const proposedEnd = new Date(proposedStart.getTime() + 45 * 60 * 1000);

      const rescheduleData = {
        appointment_id: "appointment-1",
        proposed_start: proposedStart,
        proposed_end: proposedEnd,
        notes: "Need to reschedule",
      };

      const createdReschedule = {
        id: "reschedule-1",
        is_reschedule: true,
        original_appointment_id: "appointment-1",
        original_start: mockAppointment.start,
        original_end: mockAppointment.end,
        requested_start: proposedStart,
        requested_end: proposedEnd,
        status: "PENDING",
        initiated_by: "INSTRUCTOR",
        instructor_id: "instructor-1",
        student_id: "student-1",
      };

      prisma.trainingAppointment.findFirst.mockResolvedValue(mockAppointment);
      prisma.trainingAppointment.findMany.mockResolvedValue([]);
      prisma.bookingRequest.findFirst.mockResolvedValue(null);
      prisma.bookingRequest.create.mockResolvedValue(createdReschedule);

      const result = await bookingRequestService.createRescheduleRequest(
        "instructor-1",
        rescheduleData
      );

      expect(result.is_reschedule).toBe(true);
      expect(result.status).toBe("PENDING");
      expect(result.initiated_by).toBe("INSTRUCTOR");
    });

    it("should reject reschedule for completed appointment", async () => {
      prisma.trainingAppointment.findFirst.mockResolvedValue({
        ...mockAppointment,
        status: "COMPLETED",
      });

      const proposedStart = new Date(Date.now() + 48 * 60 * 60 * 1000);

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", {
          appointment_id: "appointment-1",
          proposed_start: proposedStart,
          proposed_end: new Date(proposedStart.getTime() + 45 * 60 * 1000),
        })
      ).rejects.toThrow(/cannot_reschedule_status/i);
    });

    it("should reject reschedule to past time", async () => {
      prisma.trainingAppointment.findFirst.mockResolvedValue(mockAppointment);
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      const pastStart = new Date(Date.now() - 24 * 60 * 60 * 1000);

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", {
          appointment_id: "appointment-1",
          proposed_start: pastStart,
          proposed_end: new Date(pastStart.getTime() + 45 * 60 * 1000),
        })
      ).rejects.toThrow(/cannot_reschedule_to_past/i);
    });
  });

  // ============= Validation Tests =============

  describe("Booking Request Validation", () => {
    it("should reject booking outside booking window", async () => {
      const farFuture = new Date();
      farFuture.setDate(farFuture.getDate() + 30);

      const bookingRequestData = {
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-b",
        lesson_type: "NORMAL",
        requested_start: farFuture,
        requested_end: new Date(farFuture.getTime() + 45 * 60 * 1000),
        price: mockDecimal(50),
      };

      await expect(
        bookingRequestService.createBookingRequest(bookingRequestData)
      ).rejects.toThrow(/booking window/i);
    });

    it("should reject booking without minimum notice", async () => {
      const tooSoon = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

      const bookingRequestData = {
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-b",
        lesson_type: "NORMAL",
        requested_start: tooSoon,
        requested_end: new Date(tooSoon.getTime() + 45 * 60 * 1000),
        price: mockDecimal(50),
      };

      await expect(
        bookingRequestService.createBookingRequest(bookingRequestData)
      ).rejects.toThrow(/minimum notice/i);
    });

    it("should reject duplicate pending request for same timeslot", async () => {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const bookingRequestData = {
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-b",
        lesson_type: "NORMAL",
        requested_start: tomorrow,
        requested_end: new Date(tomorrow.getTime() + 45 * 60 * 1000),
        price: mockDecimal(50),
      };

      prisma.bookingRequest.findFirst.mockResolvedValue({ id: "existing-request" });

      await expect(
        bookingRequestService.createBookingRequest(bookingRequestData)
      ).rejects.toThrow(/pending booking request already exists/i);
    });
  });

  // ============= Vehicle Validation on Approval =============

  describe("Vehicle Validation on Approval", () => {
    it("should require vehicle for driving lessons (NORMAL type)", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-b",
        lesson_type: "NORMAL",
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { ...mockStudent, benefactors: [] },
        class: mockClass,
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);

      await expect(
        bookingRequestService.approveBookingRequest("request-1", "instructor-1", {})
      ).rejects.toThrow(/vehicle.*required|Fahrzeug.*erforderlich/i);
    });

    it("should not require vehicle for THEORY lessons", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-b",
        lesson_type: "THEORY",
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { ...mockStudent, benefactors: [] },
        class: mockClass,
      };

      const approvedRequest = { ...pendingRequest, status: "APPROVED" };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.trainingAppointment.create.mockResolvedValue({ id: "appointment-1" });
      prisma.bookingRequest.update.mockResolvedValue(approvedRequest);

      const result = await bookingRequestService.approveBookingRequest(
        "request-1",
        "instructor-1",
        {}
      );

      expect(result.status).toBe("APPROVED");
    });

    it("should reject if vehicle does not belong to instructor", async () => {
      const appointmentConflictModule = await import(
        "../../src/services/db/fahrschule/appointmentConflict.js"
      );
      const checkVehicleBelongsToInstructor =
        appointmentConflictModule.checkVehicleBelongsToInstructor as jest.Mock<any>;
      checkVehicleBelongsToInstructor.mockResolvedValue(false);

      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-b",
        lesson_type: "NORMAL",
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { ...mockStudent, benefactors: [] },
        class: mockClass,
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);

      await expect(
        bookingRequestService.approveBookingRequest("request-1", "instructor-1", {
          vehicle_id: "vehicle-other",
        })
      ).rejects.toThrow(/does not belong|gehört nicht|vehicle_not_owned/i);
    });
  });

  // ============= Billing Flow Tests =============

  describe("Billing Integration on Approval", () => {
    it("should generate invoice with IMMEDIATE billing timing", async () => {
      getBillingTiming.mockResolvedValue("IMMEDIATE");

      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-b",
        product_id: "product-1",
        lesson_type: "THEORY",
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { ...mockStudent, benefactors: [] },
        class: mockClass,
      };

      const approvedRequest = { ...pendingRequest, status: "APPROVED" };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.trainingAppointment.create.mockResolvedValue({ id: "appointment-1" });
      prisma.bookingRequest.update.mockResolvedValue(approvedRequest);

      await bookingRequestService.approveBookingRequest("request-1", "instructor-1", {});

      // Invoice is created within transaction using createAppointmentInvoiceWithTx
      expect(createAppointmentInvoiceWithTx).toHaveBeenCalledWith(
        expect.anything(), // Transaction client
        expect.objectContaining({
          appointment_id: "appointment-1",
          student_id: "student-1",
          billing_timing: "IMMEDIATE",
        })
      );
    });

    it("should defer invoice creation with ON_COMPLETION billing timing", async () => {
      getBillingTiming.mockResolvedValue("ON_COMPLETION");

      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-b",
        product_id: "product-1",
        lesson_type: "THEORY",
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { ...mockStudent, benefactors: [] },
        class: mockClass,
      };

      const approvedRequest = { ...pendingRequest, status: "APPROVED" };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.trainingAppointment.create.mockResolvedValue({ id: "appointment-1" });
      prisma.bookingRequest.update.mockResolvedValue(approvedRequest);

      await bookingRequestService.approveBookingRequest("request-1", "instructor-1", {});

      // Invoice should NOT be created immediately for ON_COMPLETION
      expect(createAppointmentInvoiceWithTx).not.toHaveBeenCalled();
    });
  });

  // ============= Count and Query Tests =============

  describe("Booking Request Queries", () => {
    it("should return correct pending request counts", async () => {
      prisma.bookingRequest.count.mockResolvedValue(5);

      const count = await bookingRequestService.getPendingRequestsCount("instructor-1");

      expect(count).toBe(5);
      expect(prisma.bookingRequest.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            instructor_id: "instructor-1",
            status: "PENDING",
            initiated_by: "STUDENT",
          }),
        })
      );
    });

    it("should filter requests by status", async () => {
      prisma.bookingRequest.findMany.mockResolvedValue([]);
      prisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getBookingRequests(
        { instructor_id: "instructor-1", status: ["PENDING", "APPROVED"] },
        { page: 1, limit: 10 }
      );

      expect(prisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: { in: ["PENDING", "APPROVED"] },
          }),
        })
      );
    });

    it("should default to STUDENT-initiated requests only", async () => {
      prisma.bookingRequest.findMany.mockResolvedValue([]);
      prisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getBookingRequests({ instructor_id: "instructor-1" });

      expect(prisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            initiated_by: "STUDENT",
          }),
        })
      );
    });
  });
});
