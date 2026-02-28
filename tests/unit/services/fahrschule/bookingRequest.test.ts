import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

/**
 * Helper to create a mock Decimal-like object for tests
 * Mimics Prisma.Decimal behavior for greaterThan and toNumber
 */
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
  };
}

// Create mock Prisma objects for reuse
const mockBookingRequest = {
  create: jest.fn(),
  findFirst: jest.fn(),
  findMany: jest.fn(),
  update: jest.fn(),
  updateMany: jest.fn(),
  count: jest.fn(),
  findUniqueOrThrow: jest.fn(),
};
const mockTrainingAppointment = {
  create: jest.fn(),
  findFirst: jest.fn(),
  findMany: jest.fn(),
  update: jest.fn(),
};
const mockInstructorBookingSettings = {
  findUnique: jest.fn(),
  create: jest.fn(),
};
const mockDrivingInstructor = { findFirst: jest.fn() };
const mockVehicle = { findMany: jest.fn() };
const mockTrainingHours = { findFirst: jest.fn() };
const mockPriceListEntryType = { findUnique: jest.fn() };
const mockStudent = { findUnique: jest.fn(), update: jest.fn() };
const mockTrainingInvoice = { create: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn(), update: jest.fn() };
const mockInvoiceLineItems = { create: jest.fn(), findMany: jest.fn() };
const mockInvoiceAuditLog = { create: jest.fn() };
const mockCreditTransaction = { create: jest.fn() };
const mockNotification = { create: jest.fn() };
const mockAccount = { findFirst: jest.fn(), findUnique: jest.fn() };
const mockClass = { findFirst: jest.fn(), findUnique: jest.fn() };

// Mock Prisma client with $transaction support
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    bookingRequest: mockBookingRequest,
    trainingAppointment: mockTrainingAppointment,
    instructorBookingSettings: mockInstructorBookingSettings,
    drivingInstructor: mockDrivingInstructor,
    vehicle: mockVehicle,
    trainingHours: mockTrainingHours,
    priceListEntryType: mockPriceListEntryType,
    student: mockStudent,
    trainingInvoice: mockTrainingInvoice,
    invoice_line_items: mockInvoiceLineItems,
    invoiceAuditLog: mockInvoiceAuditLog,
    creditTransaction: mockCreditTransaction,
    notification: mockNotification,
    account: mockAccount,
    class: mockClass,
    $transaction: jest.fn(async (callbackOrPromises: any) => {
      if (typeof callbackOrPromises === "function") {
        // Transaction with callback - create a mock tx client
        const txClient = {
          bookingRequest: mockBookingRequest,
          trainingAppointment: mockTrainingAppointment,
          instructorBookingSettings: mockInstructorBookingSettings,
          drivingInstructor: mockDrivingInstructor,
          vehicle: mockVehicle,
          trainingHours: mockTrainingHours,
          priceListEntryType: mockPriceListEntryType,
          student: mockStudent,
          trainingInvoice: mockTrainingInvoice,
          invoice_line_items: mockInvoiceLineItems,
          invoiceAuditLog: mockInvoiceAuditLog,
          creditTransaction: mockCreditTransaction,
          notification: mockNotification,
          account: mockAccount,
          class: mockClass,
        };
        return callbackOrPromises(txClient);
      }
      return Promise.all(callbackOrPromises);
    }),
  },
}));

// Mock the instructorBookingSettings module
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/instructorBookingSettings.js",
  () => ({
    __esModule: true,
    getOrCreateSettings: jest.fn(),
  })
);

// Mock the training-appointment utils to avoid Prisma.Decimal issues
jest.unstable_mockModule(
  "../../../../src/services/utils/training-appointment/index.js",
  () => ({
    __esModule: true,
    chargeStudentOrBenefactorOnCreate: jest.fn().mockResolvedValue({
      payer_student_id: "student-1",
      payer_benefactor_id: null,
    }),
  })
);

// Mock the availabilityOverride module to avoid Prisma issues
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/availabilityOverride.js",
  () => ({
    __esModule: true,
    getLessonTypeRestrictions: jest.fn().mockResolvedValue([]),
    getScheduleAdjustments: jest.fn().mockResolvedValue([]),
    isTimeSlotBlockReason: jest.fn().mockReturnValue(false),
    isScheduleAdjustmentReason: jest.fn().mockReturnValue(false),
    isLessonTypeRestrictionReason: jest.fn().mockReturnValue(false),
    isFullDayBlockReason: jest.fn().mockReturnValue(true),
    getBlockReasonCategory: jest.fn().mockReturnValue("full_day"),
    getOverridesByDateRange: jest.fn().mockResolvedValue([]),
  })
);

// Mock the document-validation-helper module
jest.unstable_mockModule("../../../../src/utils/document-validation-helper.js", () => ({
  __esModule: true,
  validateStudentDocumentsForActivity: jest.fn().mockResolvedValue(undefined),
}));

// Mock the appointmentConflict module for student conflict checking
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/appointmentConflict.js",
  () => ({
    __esModule: true,
    checkAppointmentConflicts: jest.fn().mockResolvedValue({
      hasConflict: false,
      conflicts: [],
    }),
    checkVehicleBelongsToInstructor: jest.fn().mockResolvedValue(true),
    isVehicleAvailable: jest.fn().mockResolvedValue(true),
  })
);

// Mock the companySettings module for billing timing
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/companySettings.js",
  () => ({
    __esModule: true,
    getBillingTiming: jest.fn().mockResolvedValue("IMMEDIATE"),
    getCompanySettings: jest.fn().mockResolvedValue({
      id: "company-settings-1",
      billing_timing: "IMMEDIATE",
    }),
    getCancellationPolicy: jest.fn().mockResolvedValue({
      feePercent: 100,
      isLateCancellation: true,
      matchedTier: { hours_before: 24, fee_percent: 100 },
    }),
  })
);

// Mock the appointmentInvoiceService module for invoice creation
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/appointmentInvoiceService.js",
  () => ({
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
  })
);

// Mock push notification service
jest.unstable_mockModule("../../../../src/services/push-notification-service.js", () => ({
  __esModule: true,
  sendPushNotification: jest.fn().mockResolvedValue(undefined),
  notificationTemplates: {
    newBookingRequest: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    bookingApproved: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    bookingRejected: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    bookingCancelledByStudent: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    newLessonOffer: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    lessonOfferAccepted: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    lessonOfferDeclined: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    lessonOfferWithdrawn: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    rescheduleRequest: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    rescheduleApproved: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    rescheduleRejected: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    rescheduleWithdrawn: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    studentRescheduleRequest: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    studentRescheduleApproved: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    studentRescheduleRejected: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
    studentRescheduleWithdrawn: jest.fn().mockReturnValue({ title: "Test", body: "Test", data: {} }),
  },
}));

// Mock booking notification helper
jest.unstable_mockModule("../../../../src/services/booking-notification-helper.js", () => ({
  __esModule: true,
  createNewBookingRequestNotification: jest.fn().mockResolvedValue(undefined),
  createBookingApprovedNotification: jest.fn().mockResolvedValue(undefined),
  createBookingRejectedNotification: jest.fn().mockResolvedValue(undefined),
  createBookingCancelledNotification: jest.fn().mockResolvedValue(undefined),
  createNewLessonOfferNotification: jest.fn().mockResolvedValue(undefined),
  createLessonOfferAcceptedNotification: jest.fn().mockResolvedValue(undefined),
  createLessonOfferDeclinedNotification: jest.fn().mockResolvedValue(undefined),
  createLessonOfferWithdrawnNotification: jest.fn().mockResolvedValue(undefined),
  createRescheduleRequestNotification: jest.fn().mockResolvedValue(undefined),
  createRescheduleApprovedNotification: jest.fn().mockResolvedValue(undefined),
  createRescheduleRejectedNotification: jest.fn().mockResolvedValue(undefined),
  createRescheduleWithdrawnNotification: jest.fn().mockResolvedValue(undefined),
  createStudentRescheduleRequestNotification: jest.fn().mockResolvedValue(undefined),
  createStudentRescheduleApprovedNotification: jest.fn().mockResolvedValue(undefined),
  createStudentRescheduleRejectedNotification: jest.fn().mockResolvedValue(undefined),
  createStudentRescheduleWithdrawnNotification: jest.fn().mockResolvedValue(undefined),
}));

// Mock appointmentEmailService to prevent email sending
jest.unstable_mockModule("../../../../src/services/email/appointmentEmailService.js", () => ({
  __esModule: true,
  sendAppointmentConfirmationEmail: jest.fn().mockResolvedValue(undefined),
  sendAppointmentCancellationEmail: jest.fn().mockResolvedValue(undefined),
  sendAppointmentRescheduleEmail: jest.fn().mockResolvedValue(undefined),
}));

describe("BookingRequest Service", () => {
  let bookingRequestService: typeof import("../../../../src/services/db/fahrschule/bookingRequest.js");
  let prisma: any;
  let getOrCreateSettings: jest.Mock<any>;
  let validateStudentDocumentsForActivity: jest.Mock<any>;
  let checkAppointmentConflicts: jest.Mock<any>;
  let checkVehicleBelongsToInstructor: jest.Mock<any>;
  let isVehicleAvailable: jest.Mock<any>;

  const mockSettings = {
    id: "settings-1",
    instructor_id: "instructor-1",
    auto_approve: false,
    request_expiry_hours: 24,
    booking_window_days: 14,
    min_notice_hours: 2,
  };

  const mockBookingRequestData = {
    student_id: "student-1",
    instructor_id: "instructor-1",
    class_id: "class-1",
    lesson_type: "NORMAL",
    requested_start: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
    requested_end: new Date(Date.now() + 24 * 60 * 60 * 1000 + 45 * 60 * 1000), // Tomorrow + 45min
    price: mockDecimal(50),
  };

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const settingsModule = await import(
      "../../../../src/services/db/fahrschule/instructorBookingSettings.js"
    );
    getOrCreateSettings = settingsModule.getOrCreateSettings as jest.Mock<any>;
    const documentValidationModule = await import(
      "../../../../src/utils/document-validation-helper.js"
    );
    validateStudentDocumentsForActivity =
      documentValidationModule.validateStudentDocumentsForActivity as jest.Mock<any>;
    const appointmentConflictModule = await import(
      "../../../../src/services/db/fahrschule/appointmentConflict.js"
    );
    checkAppointmentConflicts =
      appointmentConflictModule.checkAppointmentConflicts as jest.Mock<any>;
    checkVehicleBelongsToInstructor =
      appointmentConflictModule.checkVehicleBelongsToInstructor as jest.Mock<any>;
    isVehicleAvailable = appointmentConflictModule.isVehicleAvailable as jest.Mock<any>;
    bookingRequestService = await import(
      "../../../../src/services/db/fahrschule/bookingRequest.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    getOrCreateSettings.mockResolvedValue(mockSettings);
    // Default mock for trainingHours - must return valid config (validation now rejects null)
    prisma.trainingHours.findFirst.mockResolvedValue({
      id: "th-1",
      class_id: "class-1",
      product_id: "product-1",
      mins_per_hour: 45,
    });
    // Default mock for document validation - passes validation
    validateStudentDocumentsForActivity.mockResolvedValue(undefined);
    // Default mock for appointment conflicts - no conflicts
    checkAppointmentConflicts.mockResolvedValue({
      hasConflict: false,
      conflicts: [],
    });
    // Default mock for vehicle checks - pass by default
    checkVehicleBelongsToInstructor.mockResolvedValue(true);
    isVehicleAvailable.mockResolvedValue(true);
  });

  // ============= createBookingRequest Tests =============

  describe("createBookingRequest", () => {
    it("should create a booking request successfully", async () => {
      const createdRequest = {
        id: "request-1",
        ...mockBookingRequestData,
        status: "PENDING",
        expires_at: expect.any(Date),
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.bookingRequest.create.mockResolvedValue(createdRequest);

      const result = await bookingRequestService.createBookingRequest(mockBookingRequestData);

      expect(result).toEqual(createdRequest);
      expect(prisma.bookingRequest.create).toHaveBeenCalled();
      expect(getOrCreateSettings).toHaveBeenCalledWith(
        mockBookingRequestData.instructor_id,
        expect.anything()
      );
    });

    it("should throw error if booking is outside booking window", async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 30); // 30 days ahead

      const invalidData = {
        ...mockBookingRequestData,
        requested_start: futureDate,
        requested_end: new Date(futureDate.getTime() + 45 * 60 * 1000),
      };

      await expect(bookingRequestService.createBookingRequest(invalidData)).rejects.toThrow(
        /booking window/i
      );
    });

    it("should throw error if booking does not meet minimum notice", async () => {
      const soonDate = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes from now

      const invalidData = {
        ...mockBookingRequestData,
        requested_start: soonDate,
        requested_end: new Date(soonDate.getTime() + 45 * 60 * 1000),
      };

      await expect(bookingRequestService.createBookingRequest(invalidData)).rejects.toThrow(
        /minimum notice/i
      );
    });

    it("should throw error if pending request exists for same time slot", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue({ id: "existing-request" });

      await expect(
        bookingRequestService.createBookingRequest(mockBookingRequestData)
      ).rejects.toThrow(/pending booking request already exists/i);
    });

    it("should throw error if appointment exists for the time slot", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findFirst.mockResolvedValue({ id: "existing-appointment" });

      await expect(
        bookingRequestService.createBookingRequest(mockBookingRequestData)
      ).rejects.toThrow(/appointment already exists/i);
    });

    it("should auto-approve when instructor settings have auto_approve enabled", async () => {
      getOrCreateSettings.mockResolvedValue({ ...mockSettings, auto_approve: true });

      // Use THEORY lesson type which doesn't require vehicle
      const theoryBookingData = {
        ...mockBookingRequestData,
        lesson_type: "THEORY",
      };

      const pendingRequest = {
        id: "request-1",
        ...theoryBookingData,
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      const approvedRequest = {
        ...pendingRequest,
        status: "APPROVED",
      };

      prisma.bookingRequest.findFirst
        .mockResolvedValueOnce(null) // No existing instructor pending request
        .mockResolvedValueOnce(null) // No student pending request at same time
        .mockResolvedValueOnce(pendingRequest); // For approval
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findMany.mockResolvedValue([]); // No conflicts
      prisma.bookingRequest.create.mockResolvedValue(pendingRequest);
      prisma.trainingAppointment.create.mockResolvedValue({ id: "appointment-1" });
      prisma.bookingRequest.update.mockResolvedValue(approvedRequest);

      const result = await bookingRequestService.createBookingRequest(theoryBookingData);

      expect(result.status).toBe("APPROVED");
    });

    it("should throw error if student has unsigned documents", async () => {
      // Mock document validation to throw error
      const { BadRequestError } = await import("../../../../src/middleware/appError.js");
      validateStudentDocumentsForActivity.mockRejectedValue(
        new BadRequestError(
          "Cannot book appointment. The following documents must be signed first: Training Contract"
        )
      );

      await expect(
        bookingRequestService.createBookingRequest(mockBookingRequestData)
      ).rejects.toThrow(/documents must be signed/i);

      // Verify document validation was called with correct params
      expect(validateStudentDocumentsForActivity).toHaveBeenCalledWith(
        mockBookingRequestData.student_id,
        "lesson"
      );
    });

    it("should call document validation before processing booking request", async () => {
      const createdRequest = {
        id: "request-1",
        ...mockBookingRequestData,
        status: "PENDING",
        expires_at: expect.any(Date),
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.bookingRequest.create.mockResolvedValue(createdRequest);

      await bookingRequestService.createBookingRequest(mockBookingRequestData);

      // Verify document validation was called first
      expect(validateStudentDocumentsForActivity).toHaveBeenCalledWith(
        mockBookingRequestData.student_id,
        "lesson"
      );
      expect(validateStudentDocumentsForActivity).toHaveBeenCalledTimes(1);
    });

    it("should throw error if student has existing appointment at the same time", async () => {
      // Mock no existing instructor requests/appointments
      prisma.bookingRequest.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);

      // Mock student has a conflict (existing appointment with different instructor)
      const conflictStart = new Date(mockBookingRequestData.requested_start);
      checkAppointmentConflicts.mockResolvedValue({
        hasConflict: true,
        conflicts: [
          {
            type: "student",
            appointmentId: "existing-appointment-1",
            start: conflictStart,
            end: new Date(conflictStart.getTime() + 45 * 60 * 1000),
            description: "Der Fahrschüler hat bereits einen Termin zu dieser Zeit",
          },
        ],
      });

      await expect(
        bookingRequestService.createBookingRequest(mockBookingRequestData)
      ).rejects.toThrow(/student_has_conflict|bereits einen Termin|already have an appointment/i);

      // Verify checkAppointmentConflicts was called with correct params
      expect(checkAppointmentConflicts).toHaveBeenCalledWith(
        expect.objectContaining({
          instructorId: mockBookingRequestData.instructor_id,
          studentId: mockBookingRequestData.student_id,
          start: mockBookingRequestData.requested_start,
          end: mockBookingRequestData.requested_end,
        }),
        expect.anything()
      );
    });

    it("should throw error if student has pending booking request at the same time", async () => {
      // Mock no existing instructor requests/appointments
      prisma.bookingRequest.findFirst
        .mockResolvedValueOnce(null) // First call: instructor check
        .mockResolvedValueOnce({
          // Second call: student pending request check
          id: "existing-student-request",
          student_id: mockBookingRequestData.student_id,
          requested_start: mockBookingRequestData.requested_start,
          requested_end: mockBookingRequestData.requested_end,
          status: "PENDING",
        });
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);

      // No appointment conflict, but we need to check for pending request
      checkAppointmentConflicts.mockResolvedValue({
        hasConflict: false,
        conflicts: [],
      });

      await expect(
        bookingRequestService.createBookingRequest(mockBookingRequestData)
      ).rejects.toThrow(/student_has_pending_request|ausstehende Buchungsanfrage|pending booking request/i);
    });

    it("should allow booking when student has no conflicts", async () => {
      const createdRequest = {
        id: "request-1",
        ...mockBookingRequestData,
        status: "PENDING",
        expires_at: expect.any(Date),
      };

      // Mock no conflicts at all
      prisma.bookingRequest.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.bookingRequest.create.mockResolvedValue(createdRequest);

      checkAppointmentConflicts.mockResolvedValue({
        hasConflict: false,
        conflicts: [],
      });

      const result = await bookingRequestService.createBookingRequest(mockBookingRequestData);

      expect(result).toEqual(createdRequest);
      expect(checkAppointmentConflicts).toHaveBeenCalled();
    });

    it("should ignore instructor conflicts from checkAppointmentConflicts (already checked separately)", async () => {
      const createdRequest = {
        id: "request-1",
        ...mockBookingRequestData,
        status: "PENDING",
        expires_at: expect.any(Date),
      };

      // Mock no instructor conflicts from direct check
      prisma.bookingRequest.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.bookingRequest.create.mockResolvedValue(createdRequest);

      // Mock instructor conflict from checkAppointmentConflicts
      // This should NOT block booking because instructor is already checked above
      checkAppointmentConflicts.mockResolvedValue({
        hasConflict: true,
        conflicts: [
          {
            type: "instructor",
            appointmentId: "instructor-appointment",
            start: new Date(),
            end: new Date(),
            description: "Instructor has appointment",
          },
        ],
      });

      // Should still succeed because we only check for student conflicts here
      const result = await bookingRequestService.createBookingRequest(mockBookingRequestData);
      expect(result).toEqual(createdRequest);
    });
  });

  // ============= getBookingRequests Tests =============

  describe("getBookingRequests", () => {
    it("should return paginated booking requests", async () => {
      const mockRequests = [
        { id: "request-1", status: "PENDING" },
        { id: "request-2", status: "APPROVED" },
      ];

      prisma.bookingRequest.findMany.mockResolvedValue(mockRequests);
      prisma.bookingRequest.count.mockResolvedValue(2);

      const result = await bookingRequestService.getBookingRequests(
        { instructor_id: "instructor-1" },
        { page: 1, limit: 10 }
      );

      expect(result.data).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it("should filter by status", async () => {
      prisma.bookingRequest.findMany.mockResolvedValue([]);
      prisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getBookingRequests({ status: "PENDING" });

      expect(prisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PENDING",
          }),
        })
      );
    });

    it("should filter by multiple statuses", async () => {
      prisma.bookingRequest.findMany.mockResolvedValue([]);
      prisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getBookingRequests({ status: ["PENDING", "APPROVED"] });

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

    it("should filter by initiated_by when explicitly provided", async () => {
      prisma.bookingRequest.findMany.mockResolvedValue([]);
      prisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getBookingRequests({
        instructor_id: "instructor-1",
        initiated_by: "INSTRUCTOR",
      });

      expect(prisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            initiated_by: "INSTRUCTOR",
          }),
        })
      );
    });

    it("should separate student booking requests from instructor lesson offers", async () => {
      const studentRequest = {
        id: "request-1",
        status: "PENDING",
        initiated_by: "STUDENT",
        student_id: "student-1",
        instructor_id: "instructor-1",
      };

      const instructorOffer = {
        id: "request-2",
        status: "PENDING",
        initiated_by: "INSTRUCTOR",
        student_id: "student-1",
        instructor_id: "instructor-1",
      };

      // When filtering for STUDENT-initiated (booking requests)
      prisma.bookingRequest.findMany.mockResolvedValueOnce([studentRequest]);
      prisma.bookingRequest.count.mockResolvedValueOnce(1);

      const studentRequests = await bookingRequestService.getBookingRequests({
        instructor_id: "instructor-1",
        initiated_by: "STUDENT",
      });

      expect(studentRequests.data).toHaveLength(1);
      expect(studentRequests.data[0].initiated_by).toBe("STUDENT");

      // When filtering for INSTRUCTOR-initiated (lesson offers)
      prisma.bookingRequest.findMany.mockResolvedValueOnce([instructorOffer]);
      prisma.bookingRequest.count.mockResolvedValueOnce(1);

      const instructorOffers = await bookingRequestService.getBookingRequests({
        student_id: "student-1",
        initiated_by: "INSTRUCTOR",
      });

      expect(instructorOffers.data).toHaveLength(1);
      expect(instructorOffers.data[0].initiated_by).toBe("INSTRUCTOR");
    });
  });

  // ============= cancelBookingRequest Tests =============

  describe("cancelBookingRequest", () => {
    it("should cancel a pending booking request", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        status: "PENDING",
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

    it("should return null if request not found or not pending", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      const result = await bookingRequestService.cancelBookingRequest("request-1", "student-1");

      expect(result).toBeNull();
    });
  });

  // ============= approveBookingRequest Tests =============

  describe("approveBookingRequest", () => {
    beforeEach(() => {
      // Mock no conflicts by default
      prisma.trainingAppointment.findMany.mockResolvedValue([]);
      prisma.drivingInstructor.findFirst.mockResolvedValue({ id: "instructor-1" });
    });

    it("should approve a THEORY lesson without vehicle", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "THEORY", // THEORY doesn't require vehicle
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      const createdAppointment = { id: "appointment-1" };
      const approvedRequest = { ...pendingRequest, status: "APPROVED" };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.trainingAppointment.create.mockResolvedValue(createdAppointment);
      prisma.bookingRequest.update.mockResolvedValue(approvedRequest);

      const result = await bookingRequestService.approveBookingRequest(
        "request-1",
        "instructor-1",
        {}
      );

      expect(result.status).toBe("APPROVED");
      expect(prisma.trainingAppointment.create).toHaveBeenCalled();
    });

    it("should throw error for NORMAL lesson without vehicle", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "NORMAL", // NORMAL requires vehicle
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);

      await expect(
        bookingRequestService.approveBookingRequest("request-1", "instructor-1", {})
      ).rejects.toThrow(/vehicle.*required|Fahrzeug.*erforderlich/i);
    });

    it("should throw error if vehicle does not belong to instructor", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "NORMAL",
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      // Override vehicle ownership check to fail
      checkVehicleBelongsToInstructor.mockResolvedValue(false);

      await expect(
        bookingRequestService.approveBookingRequest("request-1", "instructor-1", {
          vehicle_id: "vehicle-1",
        })
      ).rejects.toThrow(/does not belong|gehört nicht zu Ihnen|vehicle_not_owned/i);
    });

    it("should throw error if vehicle is already booked", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "NORMAL",
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      // Vehicle belongs to instructor but is not available
      checkVehicleBelongsToInstructor.mockResolvedValue(true);
      isVehicleAvailable.mockResolvedValue(false);

      await expect(
        bookingRequestService.approveBookingRequest("request-1", "instructor-1", {
          vehicle_id: "vehicle-1",
        })
      ).rejects.toThrow(/already booked|bereits gebucht|vehicle_already_booked/i);
    });

    it("should throw error if there is a scheduling conflict", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "NORMAL",
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      // Vehicle checks pass
      checkVehicleBelongsToInstructor.mockResolvedValue(true);
      isVehicleAvailable.mockResolvedValue(true);

      // Return a conflicting appointment via checkAppointmentConflicts
      checkAppointmentConflicts.mockResolvedValue({
        hasConflict: true,
        conflicts: [
          {
            id: "existing-appointment",
            start: new Date(),
            end: new Date(),
            student: { first_name: "Anna", last_name: "Schmidt" },
          },
        ],
      });

      await expect(
        bookingRequestService.approveBookingRequest("request-1", "instructor-1", {
          vehicle_id: "vehicle-1",
        })
      ).rejects.toThrow(/Terminkonflikt/i);
    });

    it("should throw error if request not found or not pending", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.approveBookingRequest("request-1", "instructor-1", {})
      ).rejects.toThrow(/not found or not in pending status/i);
    });

    it("should apply modifications when approving", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "THEORY", // Use THEORY which doesn't require vehicle
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.trainingAppointment.create.mockResolvedValue({ id: "appointment-1" });
      prisma.bookingRequest.update.mockResolvedValue({ ...pendingRequest, status: "APPROVED" });

      const modifications = {
        instructor_notes: "Bring documents",
      };

      await bookingRequestService.approveBookingRequest("request-1", "instructor-1", modifications);

      expect(prisma.trainingAppointment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            instructor_notes: "Bring documents",
          }),
        })
      );
    });

    it("should approve NORMAL lesson with vehicle and create appointment", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "NORMAL",
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.drivingInstructor.findFirst.mockResolvedValue({ id: "instructor-1" });
      prisma.trainingAppointment.findFirst.mockResolvedValue(null); // Vehicle is available
      prisma.trainingAppointment.findMany.mockResolvedValue([]); // No conflicts
      prisma.trainingAppointment.create.mockResolvedValue({ id: "appointment-1" });
      prisma.bookingRequest.update.mockResolvedValue({ ...pendingRequest, status: "APPROVED" });

      const result = await bookingRequestService.approveBookingRequest(
        "request-1",
        "instructor-1",
        { vehicle_id: "vehicle-1" }
      );

      expect(result.status).toBe("APPROVED");
      expect(prisma.trainingAppointment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            vehicle_id: "vehicle-1",
          }),
        })
      );
    });
  });

  // ============= rejectBookingRequest Tests =============

  describe("rejectBookingRequest", () => {
    it("should reject a booking request with enum reason", async () => {
      const pendingRequest = {
        id: "request-1",
        instructor_id: "instructor-1",
        student_id: "student-1",
        status: "PENDING",
        instructor: { first_name: "Max", last_name: "Mustermann" },
      };

      const rejectedRequest = {
        ...pendingRequest,
        status: "REJECTED",
        rejection_reason_enum: "NOT_AVAILABLE",
        rejection_reason: null,
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.bookingRequest.update.mockResolvedValue(rejectedRequest);

      const result = await bookingRequestService.rejectBookingRequest("request-1", "instructor-1", {
        rejection_reason_enum: "NOT_AVAILABLE",
      });

      expect(result?.status).toBe("REJECTED");
      expect(result?.rejection_reason_enum).toBe("NOT_AVAILABLE");
    });

    it("should reject with custom reason when enum is OTHER", async () => {
      const pendingRequest = {
        id: "request-1",
        instructor_id: "instructor-1",
        student_id: "student-1",
        status: "PENDING",
        instructor: { first_name: "Max", last_name: "Mustermann" },
      };

      const rejectedRequest = {
        ...pendingRequest,
        status: "REJECTED",
        rejection_reason_enum: "OTHER",
        rejection_reason: "I have a personal appointment at this time",
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.bookingRequest.update.mockResolvedValue(rejectedRequest);

      const result = await bookingRequestService.rejectBookingRequest("request-1", "instructor-1", {
        rejection_reason_enum: "OTHER",
        rejection_reason: "I have a personal appointment at this time",
      });

      expect(result?.status).toBe("REJECTED");
      expect(result?.rejection_reason_enum).toBe("OTHER");
      expect(result?.rejection_reason).toBe("I have a personal appointment at this time");
    });

    it("should throw error when OTHER is selected without custom reason", async () => {
      const pendingRequest = {
        id: "request-1",
        instructor_id: "instructor-1",
        student_id: "student-1",
        status: "PENDING",
        instructor: { first_name: "Max", last_name: "Mustermann" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);

      await expect(
        bookingRequestService.rejectBookingRequest("request-1", "instructor-1", {
          rejection_reason_enum: "OTHER",
          rejection_reason: "",
        })
      ).rejects.toThrow(/individueller Grund/i);
    });

    it("should return null if request not found", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      const result = await bookingRequestService.rejectBookingRequest("request-1", "instructor-1", {
        rejection_reason_enum: "NOT_AVAILABLE",
      });

      expect(result).toBeNull();
    });
  });

  // ============= expirePendingRequests Tests =============

  describe("expirePendingRequests", () => {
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

  // ============= getPendingRequestsCount Tests =============

  describe("getPendingRequestsCount", () => {
    it("should return count of pending requests for instructor", async () => {
      prisma.bookingRequest.count.mockResolvedValue(3);

      const result = await bookingRequestService.getPendingRequestsCount("instructor-1");

      expect(result).toBe(3);
      expect(prisma.bookingRequest.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            instructor_id: "instructor-1",
            status: "PENDING",
          }),
        })
      );
    });

    it("should only count STUDENT-initiated requests (not instructor's own offers)", async () => {
      prisma.bookingRequest.count.mockResolvedValue(2);

      const result = await bookingRequestService.getPendingRequestsCount("instructor-1");

      expect(result).toBe(2);
      expect(prisma.bookingRequest.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            instructor_id: "instructor-1",
            status: "PENDING",
            initiated_by: "STUDENT",
            deleted_at: null,
          }),
        })
      );
    });

    it("should not include instructor lesson offers in the count", async () => {
      // When there are 2 student requests and 3 instructor offers,
      // the count should only return 2
      prisma.bookingRequest.count.mockResolvedValue(2);

      const result = await bookingRequestService.getPendingRequestsCount("instructor-1");

      expect(result).toBe(2);
      // Verify that initiated_by: "STUDENT" is in the query
      expect(prisma.bookingRequest.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            initiated_by: "STUDENT",
          }),
        })
      );
    });
  });

  // ============= createLessonOffer Tests (Document Validation) =============

  describe("createLessonOffer - Document Validation", () => {
    const mockLessonOfferData = {
      instructor_id: "instructor-1",
      student_id: "student-1",
      class_id: "class-1",
      lesson_type: "THEORY",
      requested_start: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
      requested_end: new Date(Date.now() + 24 * 60 * 60 * 1000 + 45 * 60 * 1000),
      price: mockDecimal(50),
    };

    beforeEach(() => {
      // Mock no conflicts by default
      prisma.bookingRequest.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findMany.mockResolvedValue([]);
      prisma.drivingInstructor.findFirst.mockResolvedValue({ id: "instructor-1" });
    });

    it("should throw error if student has unsigned documents", async () => {
      // Mock document validation to throw error
      const { BadRequestError } = await import("../../../../src/middleware/appError.js");
      validateStudentDocumentsForActivity.mockRejectedValue(
        new BadRequestError(
          "Cannot assign student to lesson. The following documents must be signed first: Training Contract (Student: Max Mustermann)"
        )
      );

      await expect(bookingRequestService.createLessonOffer(mockLessonOfferData)).rejects.toThrow(
        /documents must be signed/i
      );

      // Verify document validation was called with correct params (including student name)
      expect(validateStudentDocumentsForActivity).toHaveBeenCalledWith(
        mockLessonOfferData.student_id,
        "lesson",
        { includeStudentName: true }
      );
    });

    it("should call document validation before creating lesson offer", async () => {
      const createdOffer = {
        id: "offer-1",
        ...mockLessonOfferData,
        status: "PENDING",
        initiated_by: "INSTRUCTOR",
        expires_at: expect.any(Date),
      };

      prisma.bookingRequest.create.mockResolvedValue(createdOffer);

      await bookingRequestService.createLessonOffer(mockLessonOfferData);

      // Verify document validation was called with correct params
      expect(validateStudentDocumentsForActivity).toHaveBeenCalledWith(
        mockLessonOfferData.student_id,
        "lesson",
        { includeStudentName: true }
      );
      expect(validateStudentDocumentsForActivity).toHaveBeenCalledTimes(1);
    });
  });

  // ============= acceptLessonOffer Tests (Document Validation) =============

  describe("acceptLessonOffer - Document Validation", () => {
    const mockPendingOffer = {
      id: "offer-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      class_id: "class-1",
      lesson_type: "THEORY",
      requested_start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      requested_end: new Date(Date.now() + 24 * 60 * 60 * 1000 + 45 * 60 * 1000),
      price: mockDecimal(50),
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      expires_at: new Date(Date.now() + 23 * 60 * 60 * 1000), // Not expired
      student: {
        id: "student-1",
        first_name: "Max",
        last_name: "Mustermann",
        benefactors: [],
        branch: { payment_timing: "IMMEDIATE" },
      },
      instructor: { id: "instructor-1", first_name: "Hans", last_name: "Fahrer" },
      class: { id: "class-1" },
    };

    beforeEach(() => {
      // Mock no conflicts by default
      prisma.trainingAppointment.findMany.mockResolvedValue([]);
    });

    it("should throw error if student has unsigned documents when accepting", async () => {
      // Mock document validation to throw error
      const { BadRequestError } = await import("../../../../src/middleware/appError.js");
      validateStudentDocumentsForActivity.mockRejectedValue(
        new BadRequestError(
          "Cannot assign student to lesson. The following documents must be signed first: Training Contract"
        )
      );

      await expect(
        bookingRequestService.acceptLessonOffer("offer-1", "student-1")
      ).rejects.toThrow(/documents must be signed/i);

      // Verify document validation was called before checking the offer
      expect(validateStudentDocumentsForActivity).toHaveBeenCalledWith("student-1", "lesson");
    });

    it("should validate documents even if documents became unsigned after offer was sent", async () => {
      // This tests the scenario where:
      // 1. Instructor sends an offer (documents were signed)
      // 2. Documents were revoked/unsigned somehow
      // 3. Student tries to accept the offer
      // 4. Should fail validation

      const { BadRequestError } = await import("../../../../src/middleware/appError.js");
      validateStudentDocumentsForActivity.mockRejectedValue(
        new BadRequestError("Cannot assign student to lesson. Documents must be signed first")
      );

      await expect(
        bookingRequestService.acceptLessonOffer("offer-1", "student-1")
      ).rejects.toThrow(/documents/i);

      // Document validation should be called first, before even fetching the offer
      expect(validateStudentDocumentsForActivity).toHaveBeenCalled();
      // Prisma findFirst should NOT be called because validation failed first
      expect(prisma.bookingRequest.findFirst).not.toHaveBeenCalled();
    });

    it("should call document validation before processing acceptance", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(mockPendingOffer);
      prisma.trainingAppointment.create.mockResolvedValue({ id: "appointment-1" });
      prisma.bookingRequest.update.mockResolvedValue({
        ...mockPendingOffer,
        status: "APPROVED",
      });

      await bookingRequestService.acceptLessonOffer("offer-1", "student-1");

      // Verify document validation was called
      expect(validateStudentDocumentsForActivity).toHaveBeenCalledWith("student-1", "lesson");
      expect(validateStudentDocumentsForActivity).toHaveBeenCalledTimes(1);
    });
  });

  // ============= withdrawLessonOffer Tests =============

  describe("withdrawLessonOffer", () => {
    const mockPendingOffer = {
      id: "offer-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      class_id: "class-1",
      lesson_type: "THEORY",
      requested_start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      requested_end: new Date(Date.now() + 24 * 60 * 60 * 1000 + 45 * 60 * 1000),
      price: mockDecimal(50),
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      expires_at: new Date(Date.now() + 23 * 60 * 60 * 1000),
      student: {
        id: "student-1",
        first_name: "Max",
        last_name: "Mustermann",
      },
      instructor: {
        id: "instructor-1",
        first_name: "Hans",
        last_name: "Fahrer",
      },
    };

    it("should withdraw a pending lesson offer successfully", async () => {
      const withdrawnOffer = {
        ...mockPendingOffer,
        status: "CANCELLED",
        rejection_reason: "Vom Fahrlehrer zurückgezogen",
        responded_at: expect.any(Date),
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(mockPendingOffer);
      prisma.bookingRequest.update.mockResolvedValue(withdrawnOffer);

      const result = await bookingRequestService.withdrawLessonOffer("offer-1", "instructor-1");

      expect(result.status).toBe("CANCELLED");
      expect(result.rejection_reason).toBe("Vom Fahrlehrer zurückgezogen");
      expect(prisma.bookingRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "offer-1" },
          data: expect.objectContaining({
            status: "CANCELLED",
            rejection_reason: "Vom Fahrlehrer zurückgezogen",
            responded_at: expect.any(Date),
          }),
        })
      );
    });

    it("should throw error if offer is not found", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.withdrawLessonOffer("non-existent-offer", "instructor-1")
      ).rejects.toThrow(/nicht gefunden|nicht mehr verfügbar/i);
    });

    it("should throw error if offer does not belong to instructor", async () => {
      // findFirst returns null when instructor_id doesn't match
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.withdrawLessonOffer("offer-1", "different-instructor")
      ).rejects.toThrow(/nicht gefunden|nicht mehr verfügbar/i);

      // Verify the query included instructor_id check
      expect(prisma.bookingRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            instructor_id: "different-instructor",
          }),
        })
      );
    });

    it("should throw error if offer is not in PENDING status", async () => {
      // findFirst returns null when status is not PENDING
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.withdrawLessonOffer("offer-1", "instructor-1")
      ).rejects.toThrow(/nicht gefunden|nicht mehr verfügbar/i);

      // Verify the query included status: "PENDING" check
      expect(prisma.bookingRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PENDING",
          }),
        })
      );
    });

    it("should only withdraw INSTRUCTOR-initiated offers", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(mockPendingOffer);
      prisma.bookingRequest.update.mockResolvedValue({
        ...mockPendingOffer,
        status: "CANCELLED",
      });

      await bookingRequestService.withdrawLessonOffer("offer-1", "instructor-1");

      // Verify the query required initiated_by: "INSTRUCTOR"
      expect(prisma.bookingRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            initiated_by: "INSTRUCTOR",
          }),
        })
      );
    });

    it("should not allow withdrawing a student-initiated booking request", async () => {
      // Student-initiated requests have initiated_by: "STUDENT"
      // The query will not find them because it requires initiated_by: "INSTRUCTOR"
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.withdrawLessonOffer("student-request-1", "instructor-1")
      ).rejects.toThrow(/nicht gefunden|nicht mehr verfügbar/i);
    });

    it("should not include deleted offers", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(mockPendingOffer);
      prisma.bookingRequest.update.mockResolvedValue({
        ...mockPendingOffer,
        status: "CANCELLED",
      });

      await bookingRequestService.withdrawLessonOffer("offer-1", "instructor-1");

      // Verify the query excludes soft-deleted records
      expect(prisma.bookingRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });
  });

  // ============= Reschedule Request Tests =============

  describe("createRescheduleRequest", () => {
    const mockAppointment = {
      id: "appointment-1",
      instructor_id: "instructor-1",
      student_id: "student-1",
      class_id: "class-1",
      lesson_type: "NORMAL",
      start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      end: new Date(Date.now() + 24 * 60 * 60 * 1000 + 45 * 60 * 1000),
      status: "PLANNED",
      deleted_at: null,
      student: {
        id: "student-1",
        first_name: "Max",
        last_name: "Mustermann",
        account: { id: "account-1" },
      },
      instructor: { id: "instructor-1", first_name: "Hans", last_name: "Fahrer" },
    };

    const mockRescheduleData = {
      appointment_id: "appointment-1",
      proposed_start: new Date(Date.now() + 48 * 60 * 60 * 1000), // Day after tomorrow
      proposed_end: new Date(Date.now() + 48 * 60 * 60 * 1000 + 45 * 60 * 1000),
      notes: "Need to reschedule due to meeting",
    };

    beforeEach(() => {
      prisma.trainingAppointment.findFirst.mockResolvedValue(mockAppointment);
      prisma.trainingAppointment.findMany.mockResolvedValue([]);
      prisma.bookingRequest.findFirst.mockResolvedValue(null);
    });

    it("should create a reschedule request successfully", async () => {
      const createdRequest = {
        id: "reschedule-1",
        is_reschedule: true,
        original_appointment_id: "appointment-1",
        original_start: mockAppointment.start,
        original_end: mockAppointment.end,
        requested_start: mockRescheduleData.proposed_start,
        requested_end: mockRescheduleData.proposed_end,
        status: "PENDING",
        initiated_by: "INSTRUCTOR",
        notes: mockRescheduleData.notes,
      };

      prisma.bookingRequest.create.mockResolvedValue(createdRequest);

      const result = await bookingRequestService.createRescheduleRequest(
        "instructor-1",
        mockRescheduleData
      );

      expect(result.is_reschedule).toBe(true);
      expect(result.status).toBe("PENDING");
      expect(result.initiated_by).toBe("INSTRUCTOR");
      expect(prisma.bookingRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            is_reschedule: true,
            original_appointment_id: "appointment-1",
            initiated_by: "INSTRUCTOR",
          }),
        })
      );
    });

    it("should throw error if appointment not found", async () => {
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", mockRescheduleData)
      ).rejects.toThrow(/appointment_not_found/i);
    });

    it("should throw error if appointment is not in PLANNED status", async () => {
      prisma.trainingAppointment.findFirst.mockResolvedValue({
        ...mockAppointment,
        status: "COMPLETED",
      });

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", mockRescheduleData)
      ).rejects.toThrow(/cannot_reschedule_status/i);
    });

    it("should throw error if appointment is CANCELLED", async () => {
      prisma.trainingAppointment.findFirst.mockResolvedValue({
        ...mockAppointment,
        status: "CANCELLED",
      });

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", mockRescheduleData)
      ).rejects.toThrow(/cannot_reschedule_status/i);
    });

    it("should throw error if appointment is IN_PROGRESS", async () => {
      prisma.trainingAppointment.findFirst.mockResolvedValue({
        ...mockAppointment,
        status: "IN_PROGRESS",
      });

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", mockRescheduleData)
      ).rejects.toThrow(/cannot_reschedule_status/i);
    });

    it("should throw error if original appointment has already started (past)", async () => {
      prisma.trainingAppointment.findFirst.mockResolvedValue({
        ...mockAppointment,
        start: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
        end: new Date(Date.now() - 1 * 60 * 60 * 1000), // 1 hour ago
      });

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", mockRescheduleData)
      ).rejects.toThrow(/already_started/i);
    });

    it("should throw error if proposed time is in the past", async () => {
      const pastRescheduleData = {
        ...mockRescheduleData,
        proposed_start: new Date(Date.now() - 24 * 60 * 60 * 1000), // Yesterday
        proposed_end: new Date(Date.now() - 24 * 60 * 60 * 1000 + 45 * 60 * 1000),
      };

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", pastRescheduleData)
      ).rejects.toThrow(/cannot_reschedule_to_past/i);
    });

    it("should throw error if pending reschedule request already exists", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue({ id: "existing-reschedule" });

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", mockRescheduleData)
      ).rejects.toThrow(/reschedule_request_exists/i);
    });

    it("should throw error if there is a scheduling conflict at proposed time", async () => {
      // Mock conflict via checkAppointmentConflicts
      checkAppointmentConflicts.mockResolvedValue({
        hasConflict: true,
        conflicts: [
          {
            id: "conflict-appointment",
            start: mockRescheduleData.proposed_start,
            end: mockRescheduleData.proposed_end,
            student: { first_name: "Other", last_name: "Student" },
          },
        ],
      });

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", mockRescheduleData)
      ).rejects.toThrow(/conflict/i);
    });
  });

  describe("approveRescheduleRequest", () => {
    const mockRescheduleRequest = {
      id: "reschedule-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      class_id: "class-1",
      lesson_type: "NORMAL",
      is_reschedule: true,
      original_appointment_id: "appointment-1",
      original_start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      original_end: new Date(Date.now() + 24 * 60 * 60 * 1000 + 45 * 60 * 1000),
      requested_start: new Date(Date.now() + 48 * 60 * 60 * 1000),
      requested_end: new Date(Date.now() + 48 * 60 * 60 * 1000 + 45 * 60 * 1000),
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      expires_at: new Date(Date.now() + 23 * 60 * 60 * 1000), // Not expired
      original_appointment: {
        id: "appointment-1",
        status: "PLANNED",
        vehicle_id: "vehicle-1",
      },
      instructor: { id: "instructor-1", first_name: "Hans", last_name: "Fahrer" },
    };

    beforeEach(() => {
      prisma.trainingAppointment.findMany.mockResolvedValue([]);
    });

    it("should approve reschedule request and update appointment", async () => {
      const approvedRequest = { ...mockRescheduleRequest, status: "APPROVED" };
      const updatedAppointment = {
        ...mockRescheduleRequest.original_appointment,
        start: mockRescheduleRequest.requested_start,
        end: mockRescheduleRequest.requested_end,
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(mockRescheduleRequest);
      prisma.trainingAppointment.update.mockResolvedValue(updatedAppointment);
      prisma.bookingRequest.update.mockResolvedValue(approvedRequest);

      const result = await bookingRequestService.approveRescheduleRequest(
        "reschedule-1",
        "student-1"
      );

      expect(result.request.status).toBe("APPROVED");
      expect(prisma.trainingAppointment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "appointment-1" },
          data: expect.objectContaining({
            start: mockRescheduleRequest.requested_start,
            end: mockRescheduleRequest.requested_end,
          }),
        })
      );
    });

    it("should throw error if request not found", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.approveRescheduleRequest("non-existent", "student-1")
      ).rejects.toThrow(/reschedule_not_found/i);
    });

    it("should throw error if request is expired", async () => {
      const expiredRequest = {
        ...mockRescheduleRequest,
        expires_at: new Date(Date.now() - 1000), // Expired
      };
      prisma.bookingRequest.findFirst.mockResolvedValue(expiredRequest);

      await expect(
        bookingRequestService.approveRescheduleRequest("reschedule-1", "student-1")
      ).rejects.toThrow(/reschedule_expired/i);
    });

    it("should throw error if there is a conflict at new time", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(mockRescheduleRequest);
      // Mock conflict via checkAppointmentConflicts
      checkAppointmentConflicts.mockResolvedValue({
        hasConflict: true,
        conflicts: [
          {
            id: "conflict-appointment",
            start: mockRescheduleRequest.requested_start,
            end: mockRescheduleRequest.requested_end,
            student: { first_name: "Other", last_name: "Student" },
          },
        ],
      });

      await expect(
        bookingRequestService.approveRescheduleRequest("reschedule-1", "student-1")
      ).rejects.toThrow(/conflict/i);
    });

    it("should throw error if original appointment is no longer valid", async () => {
      const invalidRequest = {
        ...mockRescheduleRequest,
        original_appointment: {
          ...mockRescheduleRequest.original_appointment,
          status: "CANCELLED",
        },
      };
      prisma.bookingRequest.findFirst.mockResolvedValue(invalidRequest);

      await expect(
        bookingRequestService.approveRescheduleRequest("reschedule-1", "student-1")
      ).rejects.toThrow(/cannot_reschedule_status/i);
    });
  });

  describe("rejectRescheduleRequest", () => {
    const mockRescheduleRequest = {
      id: "reschedule-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      is_reschedule: true,
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      expires_at: new Date(Date.now() + 23 * 60 * 60 * 1000),
      instructor: { id: "instructor-1", first_name: "Hans", last_name: "Fahrer" },
    };

    it("should reject reschedule request successfully", async () => {
      const rejectedRequest = {
        ...mockRescheduleRequest,
        status: "REJECTED",
        rejection_reason: "I cannot make the new time",
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(mockRescheduleRequest);
      prisma.bookingRequest.update.mockResolvedValue(rejectedRequest);

      const result = await bookingRequestService.rejectRescheduleRequest(
        "reschedule-1",
        "student-1",
        { rejection_reason: "I cannot make the new time" }
      );

      expect(result.status).toBe("REJECTED");
      expect(result.rejection_reason).toBe("I cannot make the new time");
    });

    it("should reject without reason", async () => {
      const rejectedRequest = {
        ...mockRescheduleRequest,
        status: "REJECTED",
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(mockRescheduleRequest);
      prisma.bookingRequest.update.mockResolvedValue(rejectedRequest);

      const result = await bookingRequestService.rejectRescheduleRequest(
        "reschedule-1",
        "student-1",
        {}
      );

      expect(result.status).toBe("REJECTED");
    });

    it("should throw error if request not found", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.rejectRescheduleRequest("non-existent", "student-1", {})
      ).rejects.toThrow(/reschedule_not_found/i);
    });
  });

  describe("withdrawRescheduleRequest", () => {
    const mockRescheduleRequest = {
      id: "reschedule-1",
      instructor_id: "instructor-1",
      student_id: "student-1",
      is_reschedule: true,
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
    };

    it("should withdraw reschedule request successfully", async () => {
      const withdrawnRequest = {
        ...mockRescheduleRequest,
        status: "CANCELLED",
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(mockRescheduleRequest);
      prisma.bookingRequest.update.mockResolvedValue(withdrawnRequest);

      const result = await bookingRequestService.withdrawRescheduleRequest(
        "reschedule-1",
        "instructor-1"
      );

      expect(result.status).toBe("CANCELLED");
    });

    it("should throw error if request not found", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.withdrawRescheduleRequest("non-existent", "instructor-1")
      ).rejects.toThrow(/not found|nicht gefunden/i);
    });

    it("should only allow instructor who created the request to withdraw", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null); // Will not find due to instructor_id mismatch

      await expect(
        bookingRequestService.withdrawRescheduleRequest("reschedule-1", "different-instructor")
      ).rejects.toThrow(/not found|nicht gefunden/i);

      expect(prisma.bookingRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            instructor_id: "different-instructor",
          }),
        })
      );
    });
  });

  describe("getStudentRescheduleRequests", () => {
    it("should return pending reschedule requests for student", async () => {
      const mockRequests = [
        {
          id: "reschedule-1",
          student_id: "student-1",
          is_reschedule: true,
          status: "PENDING",
        },
        {
          id: "reschedule-2",
          student_id: "student-1",
          is_reschedule: true,
          status: "PENDING",
        },
      ];

      prisma.bookingRequest.findMany.mockResolvedValue(mockRequests);
      prisma.bookingRequest.count.mockResolvedValue(2);

      const result = await bookingRequestService.getStudentRescheduleRequests("student-1");

      expect(result.data).toHaveLength(2);
      expect(result.count).toBe(2);
      expect(prisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student-1",
            is_reschedule: true,
            status: "PENDING",
          }),
        })
      );
    });

    it("should exclude expired requests", async () => {
      prisma.bookingRequest.findMany.mockResolvedValue([]);
      prisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getStudentRescheduleRequests("student-1");

      expect(prisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            expires_at: { gt: expect.any(Date) },
          }),
        })
      );
    });
  });

  describe("getStudentRescheduleRequestsCount", () => {
    it("should return count of pending reschedule requests", async () => {
      prisma.bookingRequest.count.mockResolvedValue(3);

      const result = await bookingRequestService.getStudentRescheduleRequestsCount("student-1");

      expect(result).toBe(3);
      expect(prisma.bookingRequest.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student-1",
            is_reschedule: true,
            status: "PENDING",
          }),
        })
      );
    });
  });
});
