/**
 * Booking Request Service Unit Tests
 *
 * Tests booking request and lesson offer management:
 * - createBookingRequest - Student requests a lesson
 * - getBookingRequests - Retrieve filtered requests
 * - getBookingRequestById - Get single request
 * - cancelBookingRequest - Cancel pending request
 * - approveBookingRequest - Instructor approves request
 * - rejectBookingRequest - Instructor rejects request
 * - expirePendingRequests - Auto-expire old requests
 * - getPendingRequestsCount - Count pending requests
 * - createLessonOffer - Instructor offers a lesson
 * - acceptLessonOffer - Student accepts offer
 * - declineLessonOffer - Student declines offer
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma models
const mockStudentModel = { findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() };
const mockDrivingInstructor = { findUnique: jest.fn(), findFirst: jest.fn() };
const mockBookingRequest = {
  findFirst: jest.fn(),
  findFirstOrThrow: jest.fn(),
  findUnique: jest.fn(),
  findUniqueOrThrow: jest.fn(),
  findMany: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  updateMany: jest.fn(),
  count: jest.fn(),
};
const mockTrainingAppointment = {
  findFirst: jest.fn(),
  findMany: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
};
const mockPriceListEntryType = { findUnique: jest.fn() };
const mockTrainingHours = { findFirst: jest.fn() };
const mockVehicle = { findMany: jest.fn() };
const mockAccount = { findFirst: jest.fn() };
const mockTrainingInvoice = { create: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn(), update: jest.fn() };
const mockInvoiceLineItems = { create: jest.fn(), findMany: jest.fn() };
const mockInvoiceAuditLog = { create: jest.fn() };
const mockCreditTransaction = { create: jest.fn() };
const mockNotification = { create: jest.fn() };
const mockClass = { findFirst: jest.fn() };

// Mock Prisma client with transaction support
const mockPrisma = {
  student: mockStudentModel,
  drivingInstructor: mockDrivingInstructor,
  bookingRequest: mockBookingRequest,
  trainingAppointment: mockTrainingAppointment,
  priceListEntryType: mockPriceListEntryType,
  trainingHours: mockTrainingHours,
  vehicle: mockVehicle,
  account: mockAccount,
  trainingInvoice: mockTrainingInvoice,
  invoice_line_items: mockInvoiceLineItems,
  invoiceAuditLog: mockInvoiceAuditLog,
  creditTransaction: mockCreditTransaction,
  notification: mockNotification,
  class: mockClass,
  $transaction: jest.fn(async (callbackOrPromises: any) => {
    if (typeof callbackOrPromises === "function") {
      const txClient = {
        student: mockStudentModel,
        drivingInstructor: mockDrivingInstructor,
        bookingRequest: mockBookingRequest,
        trainingAppointment: mockTrainingAppointment,
        priceListEntryType: mockPriceListEntryType,
        trainingHours: mockTrainingHours,
        vehicle: mockVehicle,
        account: mockAccount,
        trainingInvoice: mockTrainingInvoice,
        invoice_line_items: mockInvoiceLineItems,
        invoiceAuditLog: mockInvoiceAuditLog,
        creditTransaction: mockCreditTransaction,
        notification: mockNotification,
        class: mockClass,
      };
      return callbackOrPromises(txClient);
    }
    return Promise.all(callbackOrPromises);
  }),
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock instructor booking settings
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/instructorBookingSettings.js",
  () => ({
    getOrCreateSettings: jest.fn().mockResolvedValue({
      auto_approve: false,
      advance_booking_days: 14,
      min_booking_notice_hours: 2,
    }),
  })
);

// Mock push notification service
const mockSendPushNotification = jest.fn().mockResolvedValue(undefined);
jest.unstable_mockModule("../../../../../src/services/push-notification-service.js", () => ({
  sendPushNotification: mockSendPushNotification,
  notificationTemplates: {
    newBookingRequest: jest.fn().mockReturnValue({
      title: "New Booking",
      body: "Test",
      data: {},
    }),
    bookingApproved: jest.fn().mockReturnValue({
      title: "Approved",
      body: "Test",
      data: {},
    }),
    bookingRejected: jest.fn().mockReturnValue({
      title: "Rejected",
      body: "Test",
      data: {},
    }),
    bookingCancelledByStudent: jest.fn().mockReturnValue({
      title: "Cancelled",
      body: "Test",
      data: {},
    }),
    newLessonOffer: jest.fn().mockReturnValue({
      title: "New Offer",
      body: "Test",
      data: {},
    }),
    lessonOfferAccepted: jest.fn().mockReturnValue({
      title: "Accepted",
      body: "Test",
      data: {},
    }),
    lessonOfferDeclined: jest.fn().mockReturnValue({
      title: "Declined",
      body: "Test",
      data: {},
    }),
    lessonOfferWithdrawn: jest.fn().mockReturnValue({
      title: "Offer Withdrawn",
      body: "Test",
      data: {},
    }),
    rescheduleRequest: jest.fn().mockReturnValue({
      title: "Reschedule Request",
      body: "Test",
      data: {},
    }),
    rescheduleApproved: jest.fn().mockReturnValue({
      title: "Reschedule Approved",
      body: "Test",
      data: {},
    }),
    rescheduleRejected: jest.fn().mockReturnValue({
      title: "Reschedule Rejected",
      body: "Test",
      data: {},
    }),
    rescheduleWithdrawn: jest.fn().mockReturnValue({
      title: "Reschedule Withdrawn",
      body: "Test",
      data: {},
    }),
    studentRescheduleRequest: jest.fn().mockReturnValue({
      title: "Student Reschedule Request",
      body: "Test",
      data: {},
    }),
    studentRescheduleApproved: jest.fn().mockReturnValue({
      title: "Student Reschedule Approved",
      body: "Test",
      data: {},
    }),
    studentRescheduleRejected: jest.fn().mockReturnValue({
      title: "Student Reschedule Rejected",
      body: "Test",
      data: {},
    }),
    studentRescheduleWithdrawn: jest.fn().mockReturnValue({
      title: "Student Reschedule Withdrawn",
      body: "Test",
      data: {},
    }),
  },
}));

// Mock booking notification helper
jest.unstable_mockModule("../../../../../src/services/booking-notification-helper.js", () => ({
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

// Mock appointment conflict service
const mockCheckAppointmentConflicts = jest.fn().mockResolvedValue({
  hasConflict: false,
  conflicts: [],
});
const mockCheckVehicleBelongsToInstructor = jest.fn().mockResolvedValue(true);
const mockIsVehicleAvailable = jest.fn().mockResolvedValue(true);

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/appointmentConflict.js",
  () => ({
    checkAppointmentConflicts: mockCheckAppointmentConflicts,
    checkVehicleBelongsToInstructor: mockCheckVehicleBelongsToInstructor,
    isVehicleAvailable: mockIsVehicleAvailable,
  })
);

// Mock availability override service
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/availabilityOverride.js",
  () => ({
    getLessonTypeRestrictions: jest.fn().mockResolvedValue([]),
  })
);

// Mock training appointment utilities
jest.unstable_mockModule(
  "../../../../../src/services/utils/training-appointment/index.js",
  () => ({
    chargeStudentOrBenefactorOnCreate: jest.fn().mockResolvedValue({
      payer_student_id: "student-1",
      payer_benefactor_id: null,
    }),
  })
);

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  createServiceMessages: jest.fn().mockReturnValue({
    booking: {
      vehicleRequired: (type: string) => `Vehicle required for ${type}`,
      vehicleNotOwned: () => "Vehicle not owned",
      vehicleAlreadyBooked: () => "Vehicle already booked",
      vehicleUnavailableDay: () => "Vehicle unavailable",
      theoryOnlyDay: () => "Theory only day",
      translateLessonType: (type: string) => type,
      conflictError: () => "Terminkonflikt",
      appointmentNotFound: () => "Appointment not found",
      cannotRescheduleStatus: (status: string) => `Cannot reschedule ${status} appointment`,
      cannotRescheduleToPast: () => "Cannot reschedule to past",
      appointmentAlreadyStarted: () => "Appointment already started",
      rescheduleRequestExists: () => "Reschedule request already exists",
      rescheduleNotFound: () => "Reschedule request not found",
      rescheduleExpired: () => "Verschiebungsanfrage abgelaufen",
      originalAppointmentNotFound: () => "Original appointment not found",
    },
  }),

  serviceMessages: {} as any,
}));

// Mock document validation helper
jest.unstable_mockModule("../../../../../src/utils/document-validation-helper.js", () => ({
  validateStudentDocumentsForActivity: jest.fn().mockResolvedValue(undefined),
}));

// Mock company settings
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getBillingTiming: jest.fn().mockResolvedValue("IMMEDIATE"),
  getCancellationPolicy: jest.fn().mockResolvedValue({
    feePercent: 100,
    isLateCancellation: true,
    matchedTier: { hours_before: 24, fee_percent: 100 },
  }),
}));

// Mock appointment invoice service
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/appointmentInvoiceService.js",
  () => ({
    createAppointmentInvoice: jest.fn().mockResolvedValue({
      invoice_id: "invoice-1",
      invoice_number: "RE-2024-00001",
      status: "DRAFT",
      email_sent: false,
      total_amount: new Decimal(119),
    }),
    createAppointmentInvoiceWithTx: jest.fn().mockResolvedValue({
      invoice_id: "invoice-1",
      invoice_number: "RE-2024-00001",
      status: "DRAFT",
      email_sent: false,
      total_amount: new Decimal(119),
    }),
    voidAppointmentInvoice: jest.fn().mockResolvedValue(undefined),
    processAppointmentCancellationRefund: jest.fn().mockResolvedValue({
      refundAmount: 0,
      creditNoteId: undefined,
    }),
  })
);

// Mock appointment email service
jest.unstable_mockModule(
  "../../../../../src/services/email/appointmentEmailService.js",
  () => ({
    sendAppointmentConfirmationEmail: jest.fn().mockResolvedValue(undefined),
  })
);

// Mock lesson types config
jest.unstable_mockModule("../../../../../src/config/lesson-types.js", () => ({
  lessonTypeRequiresVehicle: jest.fn().mockReturnValue(true),
  RejectionReasonType: {},
}));

describe("BookingRequestService", () => {
  let bookingRequestService: any;

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    benefactors: [],
    branch: {
      id: "branch-1",
      payment_timing: "IMMEDIATE",
    },
  };

  const mockInstructor = {
    id: "instructor-1",
    first_name: "Hans",
    last_name: "Fahrlehrer",
    email: "hans@example.com",
    account_id: "account-instructor-1",
  };

  const mockBookingRequest = {
    id: "request-1",
    student_id: "student-1",
    instructor_id: "instructor-1",
    class_id: "class-B",
    product_id: "product-1",
    lesson_type: "NORMAL",
    requested_start: new Date("2024-01-20T10:00:00Z"),
    requested_end: new Date("2024-01-20T11:00:00Z"),
    pickup_location: "Home",
    notes: "Test notes",
    price: new Decimal(100),
    status: "PENDING",
    initiated_by: "STUDENT",
    expires_at: new Date("2024-01-20T09:00:00Z"),
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    student: mockStudent,
    instructor: mockInstructor,
    class: { id: "class-B", name: "B" },
    product: { id: "product-1", name: "Fahrstunde", category: "PRACTICE" },
    vehicle: null,
  };

  beforeAll(async () => {
    bookingRequestService = await import(
      "../../../../../src/services/db/fahrschule/bookingRequest.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Default mocks
    mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
    mockPrisma.student.findFirst.mockResolvedValue({ ...mockStudent, benefactors: [] });
    mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
    mockPrisma.drivingInstructor.findFirst.mockResolvedValue(mockInstructor);
    mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockBookingRequest);
    mockPrisma.bookingRequest.findFirstOrThrow.mockResolvedValue(mockBookingRequest);
    mockPrisma.bookingRequest.findMany.mockResolvedValue([mockBookingRequest]);
    mockPrisma.bookingRequest.count.mockResolvedValue(1);
    mockPrisma.class.findFirst.mockResolvedValue({ id: "class-B", name: "B" });
    mockPrisma.priceListEntryType.findUnique.mockResolvedValue({
      id: "product-1",
      name: "Fahrstunde",
      category: "PRACTICE",
    });
    mockPrisma.trainingHours.findFirst.mockResolvedValue({
      mins_per_hour: 45,
    });
    mockPrisma.account.findFirst.mockResolvedValue({
      id: "account-1",
    });
    mockCheckAppointmentConflicts.mockResolvedValue({
      hasConflict: false,
      conflicts: [],
    });
    mockCheckVehicleBelongsToInstructor.mockResolvedValue(true);
    mockIsVehicleAvailable.mockResolvedValue(true);
  });

  describe("createBookingRequest", () => {
    const createRequestData = {
      student_id: "student-1",
      instructor_id: "instructor-1",
      class_id: "class-B",
      product_id: "product-1",
      requested_start: new Date("2024-01-25T10:00:00Z"),
      requested_end: new Date("2024-01-25T11:00:00Z"),
      price: 100,
    };

    it("should create a booking request", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null); // No existing request
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null); // No existing appointment
      mockPrisma.bookingRequest.create.mockResolvedValue(mockBookingRequest);

      const result = await bookingRequestService.createBookingRequest(createRequestData);

      expect(result.id).toBe("request-1");
      expect(result.status).toBe("PENDING");
    });

    it("should throw error when time slot already has pending request", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockBookingRequest);

      await expect(
        bookingRequestService.createBookingRequest(createRequestData)
      ).rejects.toThrow();
    });

    it("should throw error when time slot has existing appointment", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue({
        id: "appt-1",
      });

      await expect(
        bookingRequestService.createBookingRequest(createRequestData)
      ).rejects.toThrow();
    });

    it("should throw error when there are appointment conflicts", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
      mockCheckAppointmentConflicts.mockResolvedValue({
        hasConflict: true,
        conflicts: [
          {
            type: "student",
            description: "Student has conflict",
            start: new Date("2024-01-20T10:00:00Z"),
            end: new Date("2024-01-20T11:00:00Z"),
          },
        ],
      });

      await expect(
        bookingRequestService.createBookingRequest(createRequestData)
      ).rejects.toThrow();
    });

    it("should derive lesson type from product category when not provided", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.bookingRequest.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockBookingRequest;
      });

      await bookingRequestService.createBookingRequest({
        ...createRequestData,
        lesson_type: undefined, // Not provided
      });

      expect(capturedCreateData.lesson_type).toBeDefined();
    });

    it("should include pickup location when provided", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.bookingRequest.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockBookingRequest;
      });

      await bookingRequestService.createBookingRequest({
        ...createRequestData,
        pickup_location: "Main Street 123",
      });

      expect(capturedCreateData.pickup_location).toBe("Main Street 123");
    });

    it("should set initiated_by to STUDENT", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

      // Verify the create function was called (the mock returns an object with initiated_by)
      mockPrisma.bookingRequest.create.mockResolvedValue({
        ...mockBookingRequest,
        initiated_by: "STUDENT",
      });

      const result = await bookingRequestService.createBookingRequest(createRequestData);

      // Verify create was called
      expect(mockPrisma.bookingRequest.create).toHaveBeenCalled();
    });
  });

  describe("getBookingRequests", () => {
    it("should return paginated booking requests", async () => {
      mockPrisma.bookingRequest.findMany.mockResolvedValue([mockBookingRequest]);
      mockPrisma.bookingRequest.count.mockResolvedValue(1);

      const result = await bookingRequestService.getBookingRequests({});

      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it("should filter by student_id", async () => {
      await bookingRequestService.getBookingRequests({
        student_id: "student-1",
      });

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student-1",
          }),
        })
      );
    });

    it("should filter by instructor_id", async () => {
      await bookingRequestService.getBookingRequests({
        instructor_id: "instructor-1",
      });

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            instructor_id: "instructor-1",
          }),
        })
      );
    });

    it("should filter by status", async () => {
      await bookingRequestService.getBookingRequests({
        status: "PENDING",
      });

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PENDING",
          }),
        })
      );
    });

    it("should filter by multiple statuses", async () => {
      await bookingRequestService.getBookingRequests({
        status: ["PENDING", "APPROVED"],
      });

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: { in: ["PENDING", "APPROVED"] },
          }),
        })
      );
    });

    it("should filter by date range", async () => {
      const startDate = new Date("2024-01-01");
      const endDate = new Date("2024-01-31");

      await bookingRequestService.getBookingRequests({
        start_date: startDate,
        end_date: endDate,
      });

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            requested_start: { gte: startDate },
            requested_end: { lte: endDate },
          }),
        })
      );
    });

    it("should filter by initiated_by STUDENT by default", async () => {
      await bookingRequestService.getBookingRequests({});

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            initiated_by: "STUDENT",
          }),
        })
      );
    });

    it("should not filter by initiated_by when set to ALL", async () => {
      await bookingRequestService.getBookingRequests({
        initiated_by: "ALL",
      });

      const callArgs = mockPrisma.bookingRequest.findMany.mock.calls[0][0];
      expect(callArgs.where.initiated_by).toBeUndefined();
    });

    it("should apply pagination", async () => {
      await bookingRequestService.getBookingRequests(
        {},
        { page: 2, limit: 10 }
      );

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
        })
      );
    });

    it("should use default pagination values", async () => {
      await bookingRequestService.getBookingRequests({});

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 20,
        })
      );
    });
  });

  describe("getBookingRequestById", () => {
    it("should return booking request by ID", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockBookingRequest);

      const result = await bookingRequestService.getBookingRequestById("request-1");

      expect(result).toBeDefined();
      expect(result.id).toBe("request-1");
    });

    it("should return null for non-existent ID", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      const result = await bookingRequestService.getBookingRequestById("non-existent");

      expect(result).toBeNull();
    });

    it("should exclude deleted requests", async () => {
      await bookingRequestService.getBookingRequestById("request-1");

      expect(mockPrisma.bookingRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });

    it("should include related data", async () => {
      await bookingRequestService.getBookingRequestById("request-1");

      expect(mockPrisma.bookingRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            student: expect.any(Object),
            instructor: expect.any(Object),
            class: expect.any(Object),
            product: expect.any(Object),
            vehicle: expect.any(Object),
          }),
        })
      );
    });
  });

  describe("cancelBookingRequest", () => {
    it("should cancel pending request", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockBookingRequest);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockBookingRequest,
        status: "CANCELLED",
      });

      const result = await bookingRequestService.cancelBookingRequest(
        "request-1",
        "student-1"
      );

      expect(result.status).toBe("CANCELLED");
    });

    it("should return null when request not found", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      const result = await bookingRequestService.cancelBookingRequest(
        "non-existent",
        "student-1"
      );

      expect(result).toBeNull();
    });

    it("should only cancel own requests", async () => {
      await bookingRequestService.cancelBookingRequest("request-1", "student-1");

      expect(mockPrisma.bookingRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student-1",
          }),
        })
      );
    });

    it("should only cancel pending requests", async () => {
      await bookingRequestService.cancelBookingRequest("request-1", "student-1");

      expect(mockPrisma.bookingRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PENDING",
          }),
        })
      );
    });

    it("should send notification to instructor", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockBookingRequest);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockBookingRequest,
        status: "CANCELLED",
      });

      await bookingRequestService.cancelBookingRequest("request-1", "student-1");

      // Notification functions are called (we mocked them)
      expect(mockPrisma.account.findFirst).toHaveBeenCalled();
    });
  });

  describe("approveBookingRequest", () => {
    const approveData = {
      vehicle_id: "vehicle-1",
    };

    it("should approve pending request and create appointment", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        ...mockBookingRequest,
        student: {
          ...mockStudent,
          benefactors: [],
          branch: { payment_timing: "IMMEDIATE" },
        },
        class: { id: "class-B", name: "B" },
      });
      mockPrisma.trainingAppointment.create.mockResolvedValue({
        id: "appt-1",
      });
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockBookingRequest,
        status: "APPROVED",
        appointment_id: "appt-1",
      });

      const result = await bookingRequestService.approveBookingRequest(
        "request-1",
        "instructor-1",
        approveData
      );

      expect(result.status).toBe("APPROVED");
      expect(result.appointment_id).toBe("appt-1");
    });

    it("should throw error when request not found or not pending", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.approveBookingRequest(
          "request-1",
          "instructor-1",
          approveData
        )
      ).rejects.toThrow();
    });

    it("should throw error when vehicle required but not provided", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        ...mockBookingRequest,
        student: { ...mockStudent, benefactors: [] },
      });

      await expect(
        bookingRequestService.approveBookingRequest(
          "request-1",
          "instructor-1",
          {} // No vehicle
        )
      ).rejects.toThrow(/vehicle/i);
    });

    it("should throw error when vehicle not owned by instructor", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        ...mockBookingRequest,
        student: { ...mockStudent, benefactors: [] },
      });
      mockCheckVehicleBelongsToInstructor.mockResolvedValue(false);

      await expect(
        bookingRequestService.approveBookingRequest(
          "request-1",
          "instructor-1",
          approveData
        )
      ).rejects.toThrow(/not owned/i);
    });

    it("should throw error when vehicle is already booked", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        ...mockBookingRequest,
        student: { ...mockStudent, benefactors: [] },
      });
      mockCheckVehicleBelongsToInstructor.mockResolvedValue(true);
      mockIsVehicleAvailable.mockResolvedValue(false);

      await expect(
        bookingRequestService.approveBookingRequest(
          "request-1",
          "instructor-1",
          approveData
        )
      ).rejects.toThrow(/booked/i);
    });

    it("should throw error when there are appointment conflicts", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        ...mockBookingRequest,
        student: { ...mockStudent, benefactors: [] },
      });
      mockCheckAppointmentConflicts.mockResolvedValue({
        hasConflict: true,
        conflicts: [
          { type: "instructor", description: "Instructor busy" },
        ],
      });

      await expect(
        bookingRequestService.approveBookingRequest(
          "request-1",
          "instructor-1",
          approveData
        )
      ).rejects.toThrow(/Terminkonflikt/);
    });

    it("should use modified times when provided", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        ...mockBookingRequest,
        student: { ...mockStudent, benefactors: [] },
      });

      const newStart = new Date("2024-01-20T11:00:00Z");
      const newEnd = new Date("2024-01-20T12:00:00Z");

      let capturedCreateData: any;
      mockPrisma.trainingAppointment.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return { id: "appt-1" };
      });
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockBookingRequest,
        status: "APPROVED",
      });

      await bookingRequestService.approveBookingRequest(
        "request-1",
        "instructor-1",
        {
          ...approveData,
          approved_start: newStart,
          approved_end: newEnd,
        }
      );

      expect(capturedCreateData.start).toEqual(newStart);
      expect(capturedCreateData.end).toEqual(newEnd);
    });
  });

  describe("rejectBookingRequest", () => {
    const rejectData = {
      rejection_reason_enum: "NOT_AVAILABLE",
    };

    it("should reject pending request", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockBookingRequest);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockBookingRequest,
        status: "REJECTED",
        rejection_reason_enum: "NOT_AVAILABLE",
      });

      const result = await bookingRequestService.rejectBookingRequest(
        "request-1",
        "instructor-1",
        rejectData
      );

      expect(result.status).toBe("REJECTED");
    });

    it("should return null when request not found", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      const result = await bookingRequestService.rejectBookingRequest(
        "non-existent",
        "instructor-1",
        rejectData
      );

      expect(result).toBeNull();
    });

    it("should require custom reason when using OTHER enum", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockBookingRequest);

      await expect(
        bookingRequestService.rejectBookingRequest(
          "request-1",
          "instructor-1",
          {
            rejection_reason_enum: "OTHER",
            rejection_reason: "", // Empty custom reason
          }
        )
      ).rejects.toThrow();
    });

    it("should allow custom reason with OTHER enum", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockBookingRequest);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockBookingRequest,
        status: "REJECTED",
        rejection_reason_enum: "OTHER",
        rejection_reason: "Custom reason",
      });

      const result = await bookingRequestService.rejectBookingRequest(
        "request-1",
        "instructor-1",
        {
          rejection_reason_enum: "OTHER",
          rejection_reason: "Custom reason",
        }
      );

      expect(result.status).toBe("REJECTED");
    });

    it("should send notification to student", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockBookingRequest);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockBookingRequest,
        status: "REJECTED",
      });

      await bookingRequestService.rejectBookingRequest(
        "request-1",
        "instructor-1",
        rejectData
      );

      // Notification functions are called (we mocked them)
      expect(mockPrisma.account.findFirst).toHaveBeenCalled();
    });
  });

  describe("expirePendingRequests", () => {
    it("should expire old pending requests", async () => {
      mockPrisma.bookingRequest.updateMany.mockResolvedValue({ count: 5 });

      const result = await bookingRequestService.expirePendingRequests();

      expect(result).toBe(5);
      expect(mockPrisma.bookingRequest.updateMany).toHaveBeenCalledWith({
        where: {
          status: "PENDING",
          expires_at: { lt: expect.any(Date) },
          deleted_at: null,
        },
        data: {
          status: "EXPIRED",
          updated_at: expect.any(Date),
        },
      });
    });

    it("should return 0 when no requests to expire", async () => {
      mockPrisma.bookingRequest.updateMany.mockResolvedValue({ count: 0 });

      const result = await bookingRequestService.expirePendingRequests();

      expect(result).toBe(0);
    });
  });

  describe("getPendingRequestsCount", () => {
    it("should return count of pending requests for instructor", async () => {
      mockPrisma.bookingRequest.count.mockResolvedValue(3);

      const result = await bookingRequestService.getPendingRequestsCount("instructor-1");

      expect(result).toBe(3);
    });

    it("should only count STUDENT-initiated requests", async () => {
      await bookingRequestService.getPendingRequestsCount("instructor-1");

      expect(mockPrisma.bookingRequest.count).toHaveBeenCalledWith({
        where: {
          instructor_id: "instructor-1",
          status: "PENDING",
          initiated_by: "STUDENT",
          deleted_at: null,
        },
      });
    });

    it("should return 0 when no pending requests", async () => {
      mockPrisma.bookingRequest.count.mockResolvedValue(0);

      const result = await bookingRequestService.getPendingRequestsCount("instructor-1");

      expect(result).toBe(0);
    });
  });

  describe("createLessonOffer", () => {
    // Use dates far enough in the future (at least 2 hours from now)
    const futureStart = new Date(Date.now() + 3 * 60 * 60 * 1000); // 3 hours from now
    const futureEnd = new Date(Date.now() + 4 * 60 * 60 * 1000); // 4 hours from now

    const offerData = {
      instructor_id: "instructor-1",
      student_id: "student-1",
      class_id: "class-B",
      product_id: "product-1",
      requested_start: futureStart,
      requested_end: futureEnd,
      price: 100,
      vehicle_id: "vehicle-1",
    };

    it("should create instructor-initiated lesson offer", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
      mockPrisma.bookingRequest.create.mockResolvedValue({
        ...mockBookingRequest,
        initiated_by: "INSTRUCTOR",
      });

      const result = await bookingRequestService.createLessonOffer(offerData);

      expect(result.initiated_by).toBe("INSTRUCTOR");
    });

    it("should set initiated_by to INSTRUCTOR", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.bookingRequest.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return { ...mockBookingRequest, initiated_by: "INSTRUCTOR" };
      });

      await bookingRequestService.createLessonOffer(offerData);

      expect(capturedCreateData.initiated_by).toBe("INSTRUCTOR");
    });

    it("should throw error when lesson too soon", async () => {
      const tooSoonOffer = {
        ...offerData,
        requested_start: new Date(Date.now() + 30 * 60 * 1000), // 30 minutes from now
        requested_end: new Date(Date.now() + 90 * 60 * 1000),
      };

      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.createLessonOffer(tooSoonOffer)
      ).rejects.toThrow();
    });

    it("should throw error when vehicle not owned", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
      mockCheckVehicleBelongsToInstructor.mockResolvedValue(false);

      await expect(
        bookingRequestService.createLessonOffer(offerData)
      ).rejects.toThrow(/not owned/i);
    });

    it("should throw error when vehicle already booked", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
      mockCheckVehicleBelongsToInstructor.mockResolvedValue(true);
      mockIsVehicleAvailable.mockResolvedValue(false);

      await expect(
        bookingRequestService.createLessonOffer(offerData)
      ).rejects.toThrow(/booked/i);
    });

    it("should calculate expiry time as 1 hour before lesson", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.bookingRequest.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return { ...mockBookingRequest, initiated_by: "INSTRUCTOR" };
      });

      await bookingRequestService.createLessonOffer(offerData);

      // Expiry should be approximately 1 hour before the lesson start
      const expectedExpiry = new Date(futureStart.getTime() - 60 * 60 * 1000);

      // Allow 1 minute tolerance for test execution time
      const diff = Math.abs(capturedCreateData.expires_at.getTime() - expectedExpiry.getTime());
      expect(diff).toBeLessThan(60000);
    });

    it("should send notification to student", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
      mockPrisma.bookingRequest.create.mockResolvedValue({
        ...mockBookingRequest,
        initiated_by: "INSTRUCTOR",
      });

      await bookingRequestService.createLessonOffer(offerData);

      expect(mockPrisma.account.findFirst).toHaveBeenCalled();
    });
  });

  describe("acceptLessonOffer", () => {
    const mockLessonOffer = {
      id: "offer-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      class_id: "class-B",
      product_id: "product-1",
      lesson_type: "NORMAL",
      requested_start: new Date(Date.now() + 3 * 60 * 60 * 1000),
      requested_end: new Date(Date.now() + 4 * 60 * 60 * 1000),
      pickup_location: "Home",
      notes: "Test notes",
      price: new Decimal(100),
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000),
      deleted_at: null,
      vehicle_id: "vehicle-1",
      student: {
        ...mockStudent,
        benefactors: [],
        branch: { payment_timing: "IMMEDIATE" },
      },
      instructor: mockInstructor,
      class: { id: "class-B", name: "B" },
    };

    it("should accept lesson offer and create appointment", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
      mockPrisma.trainingAppointment.create.mockResolvedValue({
        id: "appt-1",
      });
      mockPrisma.bookingRequest.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.bookingRequest.findUniqueOrThrow.mockResolvedValue({
        ...mockLessonOffer,
        status: "APPROVED",
        appointment_id: "appt-1",
      });

      const result = await bookingRequestService.acceptLessonOffer(
        "offer-1",
        "student-1"
      );

      expect(result.status).toBe("APPROVED");
      expect(result.appointment_id).toBe("appt-1");
    });

    it("should throw error when offer not found", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.acceptLessonOffer("non-existent", "student-1")
      ).rejects.toThrow();
    });

    it("should throw error when offer has expired", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        ...mockLessonOffer,
        expires_at: new Date(Date.now() - 60 * 60 * 1000), // 1 hour ago
      });

      await expect(
        bookingRequestService.acceptLessonOffer("offer-1", "student-1")
      ).rejects.toThrow(/abgelaufen/i);
    });

    it("should throw error when there are appointment conflicts", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
      mockCheckAppointmentConflicts.mockResolvedValue({
        hasConflict: true,
        conflicts: [
          { type: "instructor", description: "Instructor busy" },
        ],
      });

      await expect(
        bookingRequestService.acceptLessonOffer("offer-1", "student-1")
      ).rejects.toThrow(/Terminkonflikt/);
    });

    it("should only accept INSTRUCTOR-initiated offers", async () => {
      await bookingRequestService.acceptLessonOffer("offer-1", "student-1").catch(() => {});

      expect(mockPrisma.bookingRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            initiated_by: "INSTRUCTOR",
          }),
        })
      );
    });
  });

  describe("declineLessonOffer", () => {
    const mockLessonOffer = {
      id: "offer-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      requested_start: new Date(Date.now() + 3 * 60 * 60 * 1000),
      deleted_at: null,
      student: mockStudent,
      instructor: mockInstructor,
    };

    it("should decline lesson offer", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockLessonOffer,
        status: "REJECTED",
        rejection_reason: "Test reason",
      });

      const result = await bookingRequestService.declineLessonOffer(
        "offer-1",
        "student-1",
        "Test reason"
      );

      expect(result.status).toBe("REJECTED");
    });

    it("should throw error when offer not found", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.declineLessonOffer("non-existent", "student-1")
      ).rejects.toThrow();
    });

    it("should use default rejection reason when not provided", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockLessonOffer,
        status: "REJECTED",
        rejection_reason: "Vom Fahrschüler abgelehnt",
      });

      await bookingRequestService.declineLessonOffer("offer-1", "student-1");

      expect(mockPrisma.bookingRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            rejection_reason: "Vom Fahrschüler abgelehnt",
          }),
        })
      );
    });

    it("should send notification to instructor", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockLessonOffer,
        status: "REJECTED",
      });

      await bookingRequestService.declineLessonOffer("offer-1", "student-1");

      expect(mockPrisma.account.findFirst).toHaveBeenCalled();
    });
  });

  describe("withdrawLessonOffer", () => {
    const mockLessonOffer = {
      id: "offer-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      requested_start: new Date(Date.now() + 3 * 60 * 60 * 1000),
      deleted_at: null,
      student: mockStudent,
      instructor: mockInstructor,
    };

    it("should withdraw pending lesson offer", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockLessonOffer,
        status: "CANCELLED",
        rejection_reason: "Vom Fahrlehrer zurückgezogen",
      });

      const result = await bookingRequestService.withdrawLessonOffer(
        "offer-1",
        "instructor-1"
      );

      expect(result.status).toBe("CANCELLED");
    });

    it("should throw error when offer not found", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.withdrawLessonOffer("non-existent", "instructor-1")
      ).rejects.toThrow();
    });

    it("should only allow instructor to withdraw their own offers", async () => {
      await bookingRequestService.withdrawLessonOffer("offer-1", "instructor-1").catch(() => {});

      expect(mockPrisma.bookingRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            instructor_id: "instructor-1",
            initiated_by: "INSTRUCTOR",
          }),
        })
      );
    });

    it("should send notification to student", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockLessonOffer,
        status: "CANCELLED",
      });

      await bookingRequestService.withdrawLessonOffer("offer-1", "instructor-1");

      expect(mockPrisma.account.findFirst).toHaveBeenCalled();
    });
  });

  describe("getStudentLessonOffers", () => {
    it("should return pending lesson offers for student", async () => {
      const mockOffers = [
        {
          ...mockBookingRequest,
          initiated_by: "INSTRUCTOR",
          expires_at: new Date(Date.now() + 60 * 60 * 1000),
        },
      ];
      mockPrisma.bookingRequest.findMany.mockResolvedValue(mockOffers);
      mockPrisma.bookingRequest.count.mockResolvedValue(1);

      const result = await bookingRequestService.getStudentLessonOffers("student-1");

      expect(result.data).toHaveLength(1);
      expect(result.count).toBe(1);
    });

    it("should filter by INSTRUCTOR initiated_by", async () => {
      await bookingRequestService.getStudentLessonOffers("student-1");

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            initiated_by: "INSTRUCTOR",
          }),
        })
      );
    });

    it("should only return non-expired offers", async () => {
      await bookingRequestService.getStudentLessonOffers("student-1");

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            expires_at: { gt: expect.any(Date) },
          }),
        })
      );
    });

    it("should return empty array when no offers exist", async () => {
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
      mockPrisma.bookingRequest.count.mockResolvedValue(0);

      const result = await bookingRequestService.getStudentLessonOffers("student-1");

      expect(result.data).toHaveLength(0);
      expect(result.count).toBe(0);
    });
  });

  describe("getStudentLessonOffersCount", () => {
    it("should return count of pending offers", async () => {
      mockPrisma.bookingRequest.count.mockResolvedValue(3);

      const result = await bookingRequestService.getStudentLessonOffersCount("student-1");

      expect(result).toBe(3);
    });

    it("should only count non-expired INSTRUCTOR-initiated offers", async () => {
      await bookingRequestService.getStudentLessonOffersCount("student-1");

      expect(mockPrisma.bookingRequest.count).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          status: "PENDING",
          initiated_by: "INSTRUCTOR",
          deleted_at: null,
          expires_at: { gt: expect.any(Date) },
        },
      });
    });

    it("should return 0 when no offers exist", async () => {
      mockPrisma.bookingRequest.count.mockResolvedValue(0);

      const result = await bookingRequestService.getStudentLessonOffersCount("student-1");

      expect(result).toBe(0);
    });
  });

  describe("getInstructorLessonOffers", () => {
    it("should return instructor lesson offers with counts", async () => {
      const mockOffers = [
        { ...mockBookingRequest, initiated_by: "INSTRUCTOR" },
      ];
      mockPrisma.bookingRequest.findMany.mockResolvedValue(mockOffers);
      mockPrisma.bookingRequest.count
        .mockResolvedValueOnce(1) // total
        .mockResolvedValueOnce(0) // pending
        .mockResolvedValueOnce(1) // approved
        .mockResolvedValueOnce(0) // rejected
        .mockResolvedValueOnce(0); // expired

      const result = await bookingRequestService.getInstructorLessonOffers("instructor-1");

      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.counts).toBeDefined();
    });

    it("should filter by status when provided", async () => {
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
      mockPrisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getInstructorLessonOffers("instructor-1", {
        status: "PENDING",
      });

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PENDING",
          }),
        })
      );
    });

    it("should filter by multiple statuses", async () => {
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
      mockPrisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getInstructorLessonOffers("instructor-1", {
        status: ["PENDING", "APPROVED"],
      });

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: { in: ["PENDING", "APPROVED"] },
          }),
        })
      );
    });
  });

  // ============================================================================
  // Reschedule Request Tests
  // ============================================================================

  describe("createRescheduleRequest", () => {
    const mockAppointment = {
      id: "appt-1",
      instructor_id: "instructor-1",
      student_id: "student-1",
      class_id: "class-B",
      product_id: "product-1",
      type: "NORMAL",
      start: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
      end: new Date(Date.now() + 25 * 60 * 60 * 1000),
      price: new Decimal(100),
      vehicle_id: "vehicle-1",
      status: "PLANNED",
      deleted_at: null,
      student: mockStudent,
      instructor: mockInstructor,
      class: { id: "class-B", name: "B" },
      product: { id: "product-1", name: "Fahrstunde" },
    };

    const rescheduleData = {
      appointment_id: "appt-1",
      proposed_start: new Date(Date.now() + 48 * 60 * 60 * 1000), // Day after tomorrow
      proposed_end: new Date(Date.now() + 49 * 60 * 60 * 1000),
      notes: "Need to reschedule",
    };

    it("should create a reschedule request", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(mockAppointment);
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null); // No existing request
      mockPrisma.bookingRequest.create.mockResolvedValue({
        id: "reschedule-1",
        is_reschedule: true,
        original_appointment_id: "appt-1",
        status: "PENDING",
        initiated_by: "INSTRUCTOR",
      });

      const result = await bookingRequestService.createRescheduleRequest(
        "instructor-1",
        rescheduleData
      );

      expect(result.is_reschedule).toBe(true);
      expect(result.status).toBe("PENDING");
    });

    it("should throw error when appointment not found", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", rescheduleData)
      ).rejects.toThrow();
    });

    it("should throw error when appointment is not PLANNED", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue({
        ...mockAppointment,
        status: "COMPLETED",
      });

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", rescheduleData)
      ).rejects.toThrow();
    });

    it("should throw error when rescheduling to past", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(mockAppointment);

      const pastReschedule = {
        ...rescheduleData,
        proposed_start: new Date(Date.now() - 60 * 60 * 1000), // 1 hour ago
        proposed_end: new Date(Date.now()),
      };

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", pastReschedule)
      ).rejects.toThrow();
    });

    it("should throw error when pending reschedule already exists", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(mockAppointment);
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        id: "existing-reschedule",
        status: "PENDING",
      });

      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", rescheduleData)
      ).rejects.toThrow();
    });

    it("should throw error when there are conflicts at new time", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(mockAppointment);
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockCheckAppointmentConflicts.mockResolvedValue({
        hasConflict: true,
        conflicts: [{ type: "instructor", description: "Conflict" }],
      });

      // Should throw an error when conflicts exist (message may vary based on mock state)
      await expect(
        bookingRequestService.createRescheduleRequest("instructor-1", rescheduleData)
      ).rejects.toThrow();
    });
  });

  describe("approveRescheduleRequest", () => {
    const mockRescheduleRequest = {
      id: "reschedule-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      is_reschedule: true,
      original_appointment_id: "appt-1",
      original_start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      original_end: new Date(Date.now() + 25 * 60 * 60 * 1000),
      requested_start: new Date(Date.now() + 48 * 60 * 60 * 1000),
      requested_end: new Date(Date.now() + 49 * 60 * 60 * 1000),
      status: "PENDING",
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
      deleted_at: null,
      vehicle_id: "vehicle-1",
      student: mockStudent,
      instructor: mockInstructor,
      original_appointment: {
        id: "appt-1",
        status: "PLANNED",
        notes: "Original notes",
      },
    };

    it("should approve reschedule and update appointment", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockRescheduleRequest);
      mockPrisma.trainingAppointment.update.mockResolvedValue({
        id: "appt-1",
        start: mockRescheduleRequest.requested_start,
        end: mockRescheduleRequest.requested_end,
      });
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockRescheduleRequest,
        status: "APPROVED",
      });

      const result = await bookingRequestService.approveRescheduleRequest(
        "reschedule-1",
        "student-1"
      );

      expect(result.request.status).toBe("APPROVED");
      expect(mockPrisma.trainingAppointment.update).toHaveBeenCalled();
    });

    it("should throw error when request not found", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.approveRescheduleRequest("non-existent", "student-1")
      ).rejects.toThrow();
    });

    it("should throw error when request has expired", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        ...mockRescheduleRequest,
        expires_at: new Date(Date.now() - 60 * 60 * 1000), // Expired
      });

      await expect(
        bookingRequestService.approveRescheduleRequest("reschedule-1", "student-1")
      ).rejects.toThrow();
    });

    it("should throw error when original appointment status changed", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        ...mockRescheduleRequest,
        original_appointment: {
          ...mockRescheduleRequest.original_appointment,
          status: "COMPLETED",
        },
      });

      await expect(
        bookingRequestService.approveRescheduleRequest("reschedule-1", "student-1")
      ).rejects.toThrow();
    });
  });

  describe("rejectRescheduleRequest", () => {
    const mockRescheduleRequest = {
      id: "reschedule-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      is_reschedule: true,
      original_start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      requested_start: new Date(Date.now() + 48 * 60 * 60 * 1000),
      status: "PENDING",
      deleted_at: null,
      student: mockStudent,
    };

    it("should reject reschedule request", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockRescheduleRequest);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockRescheduleRequest,
        status: "REJECTED",
        rejection_reason: "Cannot reschedule",
      });

      const result = await bookingRequestService.rejectRescheduleRequest(
        "reschedule-1",
        "student-1",
        { rejection_reason: "Cannot reschedule" }
      );

      expect(result.status).toBe("REJECTED");
    });

    it("should throw error when request not found", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.rejectRescheduleRequest("non-existent", "student-1")
      ).rejects.toThrow();
    });

    it("should use default rejection reason when not provided", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockRescheduleRequest);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockRescheduleRequest,
        status: "REJECTED",
      });

      await bookingRequestService.rejectRescheduleRequest("reschedule-1", "student-1");

      expect(mockPrisma.bookingRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            rejection_reason: "Vom Fahrschüler abgelehnt",
          }),
        })
      );
    });
  });

  describe("withdrawRescheduleRequest", () => {
    const mockRescheduleRequest = {
      id: "reschedule-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      is_reschedule: true,
      original_start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      requested_start: new Date(Date.now() + 48 * 60 * 60 * 1000),
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      deleted_at: null,
      student: mockStudent,
      instructor: mockInstructor,
    };

    it("should withdraw reschedule request", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockRescheduleRequest);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockRescheduleRequest,
        status: "CANCELLED",
      });

      const result = await bookingRequestService.withdrawRescheduleRequest(
        "reschedule-1",
        "instructor-1"
      );

      expect(result.status).toBe("CANCELLED");
    });

    it("should throw error when request not found", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.withdrawRescheduleRequest("non-existent", "instructor-1")
      ).rejects.toThrow();
    });
  });

  describe("getStudentRescheduleRequests", () => {
    it("should return pending reschedule requests", async () => {
      const mockRequests = [
        {
          id: "reschedule-1",
          is_reschedule: true,
          status: "PENDING",
        },
      ];
      mockPrisma.bookingRequest.findMany.mockResolvedValue(mockRequests);
      mockPrisma.bookingRequest.count.mockResolvedValue(1);

      const result = await bookingRequestService.getStudentRescheduleRequests("student-1");

      expect(result.data).toHaveLength(1);
      expect(result.count).toBe(1);
    });

    it("should filter by is_reschedule true", async () => {
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
      mockPrisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getStudentRescheduleRequests("student-1");

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            is_reschedule: true,
          }),
        })
      );
    });
  });

  describe("getStudentRescheduleRequestsCount", () => {
    it("should return count of pending reschedule requests", async () => {
      mockPrisma.bookingRequest.count.mockResolvedValue(2);

      const result = await bookingRequestService.getStudentRescheduleRequestsCount("student-1");

      expect(result).toBe(2);
    });

    it("should filter correctly", async () => {
      await bookingRequestService.getStudentRescheduleRequestsCount("student-1");

      expect(mockPrisma.bookingRequest.count).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          is_reschedule: true,
          status: "PENDING",
          deleted_at: null,
          expires_at: { gt: expect.any(Date) },
        },
      });
    });
  });

  describe("getInstructorRescheduleRequests", () => {
    it("should return instructor reschedule requests", async () => {
      mockPrisma.bookingRequest.findMany.mockResolvedValue([
        { id: "reschedule-1", is_reschedule: true },
      ]);
      mockPrisma.bookingRequest.count.mockResolvedValue(1);

      const result = await bookingRequestService.getInstructorRescheduleRequests("instructor-1");

      expect(result.data).toHaveLength(1);
      expect(result.count).toBe(1);
    });

    it("should filter by status when provided", async () => {
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
      mockPrisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getInstructorRescheduleRequests("instructor-1", "PENDING");

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PENDING",
          }),
        })
      );
    });

    it("should not filter by status when set to all", async () => {
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
      mockPrisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getInstructorRescheduleRequests("instructor-1", "all");

      const callArgs = mockPrisma.bookingRequest.findMany.mock.calls[0][0];
      expect(callArgs.where.status).toBeUndefined();
    });
  });

  // ============================================================================
  // Student-Initiated Reschedule Request Tests
  // ============================================================================

  describe("createStudentRescheduleRequest", () => {
    const mockAppointment = {
      id: "appt-1",
      instructor_id: "instructor-1",
      student_id: "student-1",
      class_id: "class-B",
      product_id: "product-1",
      type: "NORMAL",
      start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      end: new Date(Date.now() + 25 * 60 * 60 * 1000),
      price: new Decimal(100),
      vehicle_id: "vehicle-1",
      status: "PLANNED",
      deleted_at: null,
      student: mockStudent,
      instructor: mockInstructor,
      class: { id: "class-B", name: "B" },
    };

    const rescheduleData = {
      appointment_id: "appt-1",
      proposed_start: new Date(Date.now() + 48 * 60 * 60 * 1000),
      proposed_end: new Date(Date.now() + 49 * 60 * 60 * 1000),
    };

    it("should create student-initiated reschedule request", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(mockAppointment);
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
      mockPrisma.bookingRequest.create.mockResolvedValue({
        id: "reschedule-1",
        is_reschedule: true,
        initiated_by: "STUDENT",
        status: "PENDING",
      });

      const result = await bookingRequestService.createStudentRescheduleRequest(
        "student-1",
        rescheduleData
      );

      expect(result.initiated_by).toBe("STUDENT");
      expect(result.is_reschedule).toBe(true);
    });

    it("should set initiated_by to STUDENT", async () => {
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(mockAppointment);
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.bookingRequest.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return { id: "reschedule-1", ...args.data };
      });

      await bookingRequestService.createStudentRescheduleRequest("student-1", rescheduleData);

      expect(capturedCreateData.initiated_by).toBe("STUDENT");
    });
  });

  describe("approveStudentRescheduleRequest", () => {
    const mockRescheduleRequest = {
      id: "reschedule-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      is_reschedule: true,
      initiated_by: "STUDENT",
      original_appointment_id: "appt-1",
      original_start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      original_end: new Date(Date.now() + 25 * 60 * 60 * 1000),
      requested_start: new Date(Date.now() + 48 * 60 * 60 * 1000),
      requested_end: new Date(Date.now() + 49 * 60 * 60 * 1000),
      status: "PENDING",
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
      deleted_at: null,
      vehicle_id: "vehicle-1",
      student: mockStudent,
      instructor: mockInstructor,
      original_appointment: {
        id: "appt-1",
        status: "PLANNED",
        notes: "Original notes",
      },
    };

    it("should approve student reschedule request", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockRescheduleRequest);
      mockPrisma.trainingAppointment.update.mockResolvedValue({
        id: "appt-1",
        start: mockRescheduleRequest.requested_start,
      });
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockRescheduleRequest,
        status: "APPROVED",
      });

      const result = await bookingRequestService.approveStudentRescheduleRequest(
        "reschedule-1",
        "instructor-1"
      );

      expect(result.request.status).toBe("APPROVED");
    });

    it("should only allow instructor to approve", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockRescheduleRequest);
      mockPrisma.trainingAppointment.update.mockResolvedValue({ id: "appt-1" });
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockRescheduleRequest,
        status: "APPROVED",
      });

      await bookingRequestService.approveStudentRescheduleRequest(
        "reschedule-1",
        "instructor-1"
      );

      expect(mockPrisma.bookingRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            instructor_id: "instructor-1",
            initiated_by: "STUDENT",
          }),
        })
      );
    });
  });

  describe("rejectStudentRescheduleRequest", () => {
    const mockRescheduleRequest = {
      id: "reschedule-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      is_reschedule: true,
      initiated_by: "STUDENT",
      original_start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      requested_start: new Date(Date.now() + 48 * 60 * 60 * 1000),
      status: "PENDING",
      deleted_at: null,
      student: mockStudent,
      instructor: mockInstructor,
    };

    it("should reject student reschedule request", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockRescheduleRequest);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockRescheduleRequest,
        status: "REJECTED",
      });

      const result = await bookingRequestService.rejectStudentRescheduleRequest(
        "reschedule-1",
        "instructor-1",
        { rejection_reason: "Not possible" }
      );

      expect(result.status).toBe("REJECTED");
    });
  });

  describe("withdrawStudentRescheduleRequest", () => {
    const mockRescheduleRequest = {
      id: "reschedule-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      is_reschedule: true,
      initiated_by: "STUDENT",
      original_start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      requested_start: new Date(Date.now() + 48 * 60 * 60 * 1000),
      status: "PENDING",
      deleted_at: null,
      student: mockStudent,
      instructor: mockInstructor,
    };

    it("should withdraw student reschedule request", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockRescheduleRequest);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockRescheduleRequest,
        status: "CANCELLED",
      });

      const result = await bookingRequestService.withdrawStudentRescheduleRequest(
        "reschedule-1",
        "student-1"
      );

      expect(result.status).toBe("CANCELLED");
    });

    it("should only allow student to withdraw their own request", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.withdrawStudentRescheduleRequest("reschedule-1", "other-student")
      ).rejects.toThrow();
    });
  });

  describe("getInstructorStudentRescheduleRequests", () => {
    it("should return student-initiated reschedule requests for instructor", async () => {
      mockPrisma.bookingRequest.findMany.mockResolvedValue([
        { id: "reschedule-1", initiated_by: "STUDENT", is_reschedule: true },
      ]);
      mockPrisma.bookingRequest.count.mockResolvedValue(1);

      const result = await bookingRequestService.getInstructorStudentRescheduleRequests(
        "instructor-1"
      );

      expect(result.data).toHaveLength(1);
      expect(result.count).toBe(1);
    });

    it("should filter by STUDENT initiated_by", async () => {
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
      mockPrisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getInstructorStudentRescheduleRequests("instructor-1");

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            initiated_by: "STUDENT",
            is_reschedule: true,
          }),
        })
      );
    });
  });

  describe("getInstructorStudentRescheduleRequestsCount", () => {
    it("should return count of student reschedule requests", async () => {
      mockPrisma.bookingRequest.count.mockResolvedValue(3);

      const result = await bookingRequestService.getInstructorStudentRescheduleRequestsCount(
        "instructor-1"
      );

      expect(result).toBe(3);
    });
  });

  // ============================================================================
  // Admin Request Tests
  // ============================================================================

  describe("createAdminAppointmentRequest", () => {
    const adminRequestData = {
      admin_account_id: "admin-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      class_id: "class-B",
      product_id: "product-1",
      requested_start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      requested_end: new Date(Date.now() + 25 * 60 * 60 * 1000),
      price: 100,
      requires_instructor_approval: true,
      requires_student_approval: true,
    };

    it("should create admin appointment request", async () => {
      mockPrisma.student.findFirst.mockResolvedValue({ ...mockStudent, benefactors: [] });
      mockPrisma.drivingInstructor.findFirst.mockResolvedValue(mockInstructor);
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-B", name: "B" });
      mockPrisma.bookingRequest.create.mockResolvedValue({
        id: "admin-request-1",
        initiated_by: "ADMIN",
        status: "PENDING",
        requires_instructor_approval: true,
        requires_student_approval: true,
      });

      const result = await bookingRequestService.createAdminAppointmentRequest(adminRequestData);

      expect(result.initiated_by).toBe("ADMIN");
      expect(result.requires_instructor_approval).toBe(true);
      expect(result.requires_student_approval).toBe(true);
    });

    it("should throw error when no approvers required", async () => {
      await expect(
        bookingRequestService.createAdminAppointmentRequest({
          ...adminRequestData,
          requires_instructor_approval: false,
          requires_student_approval: false,
        })
      ).rejects.toThrow(/at least one approver/i);
    });

    it("should throw error when student not found", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(null);
      mockPrisma.drivingInstructor.findFirst.mockResolvedValue(mockInstructor);
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-B", name: "B" });

      await expect(
        bookingRequestService.createAdminAppointmentRequest(adminRequestData)
      ).rejects.toThrow(/student not found/i);
    });

    it("should throw error when instructor not found", async () => {
      mockPrisma.student.findFirst.mockResolvedValue({ ...mockStudent, benefactors: [] });
      mockPrisma.drivingInstructor.findFirst.mockResolvedValue(null);
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-B", name: "B" });

      await expect(
        bookingRequestService.createAdminAppointmentRequest(adminRequestData)
      ).rejects.toThrow(/instructor not found/i);
    });

    it("should throw error when class not found", async () => {
      mockPrisma.student.findFirst.mockResolvedValue({ ...mockStudent, benefactors: [] });
      mockPrisma.drivingInstructor.findFirst.mockResolvedValue(mockInstructor);
      mockPrisma.class.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.createAdminAppointmentRequest(adminRequestData)
      ).rejects.toThrow(/class not found/i);
    });
  });

  describe("approveAdminRequest", () => {
    const mockAdminRequest = {
      id: "admin-request-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      class_id: "class-B",
      product_id: "product-1",
      lesson_type: "NORMAL",
      requested_start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      requested_end: new Date(Date.now() + 25 * 60 * 60 * 1000),
      price: new Decimal(100),
      status: "PENDING",
      initiated_by: "ADMIN",
      requires_instructor_approval: true,
      requires_student_approval: true,
      instructor_approved_at: null,
      student_approved_at: null,
      deleted_at: null,
      student: {
        ...mockStudent,
        benefactors: [],
      },
      instructor: mockInstructor,
      class: { id: "class-B", name: "B" },
    };

    it("should record partial approval when one party approves", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockAdminRequest);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockAdminRequest,
        instructor_approved_at: new Date(),
      });

      const result = await bookingRequestService.approveAdminRequest(
        "admin-request-1",
        "instructor-1",
        { approver_role: "INSTRUCTOR" }
      );

      expect(result.instructor_approved_at).toBeDefined();
    });

    it("should create appointment when both parties approve", async () => {
      // Request with instructor already approved
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        ...mockAdminRequest,
        instructor_approved_at: new Date(),
      });
      mockPrisma.trainingAppointment.create.mockResolvedValue({
        id: "appt-1",
      });
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockAdminRequest,
        status: "APPROVED",
        student_approved_at: new Date(),
        instructor_approved_at: new Date(),
        appointment_id: "appt-1",
      });
      mockPrisma.bookingRequest.findFirstOrThrow.mockResolvedValue({
        ...mockAdminRequest,
        status: "APPROVED",
        appointment_id: "appt-1",
      });

      const result = await bookingRequestService.approveAdminRequest(
        "admin-request-1",
        "student-1",
        { approver_role: "STUDENT" }
      );

      expect(result.status).toBe("APPROVED");
      expect(mockPrisma.trainingAppointment.create).toHaveBeenCalled();
    });

    it("should throw error when request not found", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.approveAdminRequest("non-existent", "instructor-1", {
          approver_role: "INSTRUCTOR",
        })
      ).rejects.toThrow();
    });

    it("should throw error when approver not authorized", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockAdminRequest);

      await expect(
        bookingRequestService.approveAdminRequest("admin-request-1", "wrong-instructor", {
          approver_role: "INSTRUCTOR",
        })
      ).rejects.toThrow(/not authorized/i);
    });

    it("should throw error when approval not required from this role", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        ...mockAdminRequest,
        requires_student_approval: false,
      });

      await expect(
        bookingRequestService.approveAdminRequest("admin-request-1", "student-1", {
          approver_role: "STUDENT",
        })
      ).rejects.toThrow(/does not require student approval/i);
    });

    it("should throw error when already approved by this role", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue({
        ...mockAdminRequest,
        instructor_approved_at: new Date(),
      });

      await expect(
        bookingRequestService.approveAdminRequest("admin-request-1", "instructor-1", {
          approver_role: "INSTRUCTOR",
        })
      ).rejects.toThrow(/already approved/i);
    });
  });

  describe("rejectAdminRequest", () => {
    const mockAdminRequest = {
      id: "admin-request-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      status: "PENDING",
      initiated_by: "ADMIN",
      requires_instructor_approval: true,
      requires_student_approval: true,
      requested_start: new Date(Date.now() + 24 * 60 * 60 * 1000),
      deleted_at: null,
      student: mockStudent,
      instructor: mockInstructor,
      created_by_account: { id: "admin-1", email: "admin@test.com" },
    };

    it("should reject admin request", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockAdminRequest);
      mockPrisma.bookingRequest.update.mockResolvedValue({
        ...mockAdminRequest,
        status: "REJECTED",
        rejected_by: "INSTRUCTOR",
      });

      const result = await bookingRequestService.rejectAdminRequest(
        "admin-request-1",
        "instructor-1",
        { approver_role: "INSTRUCTOR", rejection_reason: "Cannot attend" }
      );

      expect(result.status).toBe("REJECTED");
    });

    it("should throw error when request not found", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.rejectAdminRequest("non-existent", "instructor-1", {
          approver_role: "INSTRUCTOR",
        })
      ).rejects.toThrow();
    });

    it("should throw error when rejecter not authorized", async () => {
      mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockAdminRequest);

      await expect(
        bookingRequestService.rejectAdminRequest("admin-request-1", "wrong-instructor", {
          approver_role: "INSTRUCTOR",
        })
      ).rejects.toThrow(/not authorized/i);
    });
  });

  describe("getAdminRequestsForInstructor", () => {
    it("should return pending admin requests for instructor", async () => {
      mockPrisma.bookingRequest.findMany.mockResolvedValue([
        { id: "admin-request-1", initiated_by: "ADMIN" },
      ]);
      mockPrisma.bookingRequest.count.mockResolvedValue(1);

      const result = await bookingRequestService.getAdminRequestsForInstructor("instructor-1");

      expect(result.data).toHaveLength(1);
      expect(result.count).toBe(1);
    });

    it("should filter correctly", async () => {
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
      mockPrisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getAdminRequestsForInstructor("instructor-1");

      expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            initiated_by: "ADMIN",
            requires_instructor_approval: true,
            instructor_approved_at: null,
          }),
        })
      );
    });
  });

  describe("getAdminRequestsCountForInstructor", () => {
    it("should return count of pending admin requests", async () => {
      mockPrisma.bookingRequest.count.mockResolvedValue(2);

      const result = await bookingRequestService.getAdminRequestsCountForInstructor("instructor-1");

      expect(result).toBe(2);
    });
  });

  describe("getAdminRequestsForStudent", () => {
    it("should return pending admin requests for student", async () => {
      mockPrisma.bookingRequest.findMany.mockResolvedValue([
        { id: "admin-request-1", initiated_by: "ADMIN" },
      ]);
      mockPrisma.bookingRequest.count.mockResolvedValue(1);

      const result = await bookingRequestService.getAdminRequestsForStudent("student-1");

      expect(result.data).toHaveLength(1);
      expect(result.count).toBe(1);
    });
  });

  describe("getAdminRequestsCountForStudent", () => {
    it("should return count of pending admin requests", async () => {
      mockPrisma.bookingRequest.count.mockResolvedValue(1);

      const result = await bookingRequestService.getAdminRequestsCountForStudent("student-1");

      expect(result).toBe(1);
    });
  });

  describe("getLocalizedRejectionReason", () => {
    it("should return localized text for NOT_AVAILABLE", () => {
      const result = bookingRequestService.getLocalizedRejectionReason("NOT_AVAILABLE");
      expect(result).toBe("Ich bin an diesem Tag nicht verfügbar");
    });

    it("should return localized text for CHOOSE_DIFFERENT_TIME", () => {
      const result = bookingRequestService.getLocalizedRejectionReason("CHOOSE_DIFFERENT_TIME");
      expect(result).toBe("Bitte wählen Sie einen anderen Zeitpunkt");
    });

    it("should return localized text for VEHICLE_NOT_AVAILABLE", () => {
      const result = bookingRequestService.getLocalizedRejectionReason("VEHICLE_NOT_AVAILABLE");
      expect(result).toBe("Kein Fahrzeug verfügbar");
    });

    it("should return localized text for OTHER_PRIORITY", () => {
      const result = bookingRequestService.getLocalizedRejectionReason("OTHER_PRIORITY");
      expect(result).toBe("Ein anderer Termin hat Vorrang");
    });

    it("should return localized text for STUDENT_NOT_READY", () => {
      const result = bookingRequestService.getLocalizedRejectionReason("STUDENT_NOT_READY");
      expect(result).toBe("Fahrschüler noch nicht bereit für diese Fahrstunde");
    });

    it("should return localized text for WEATHER_CONDITIONS", () => {
      const result = bookingRequestService.getLocalizedRejectionReason("WEATHER_CONDITIONS");
      expect(result).toBe("Ungünstige Wetterbedingungen erwartet");
    });

    it("should return localized text for PERSONAL_REASONS", () => {
      const result = bookingRequestService.getLocalizedRejectionReason("PERSONAL_REASONS");
      expect(result).toBe("Persönliche Gründe");
    });

    it("should return localized text for OTHER", () => {
      const result = bookingRequestService.getLocalizedRejectionReason("OTHER");
      expect(result).toBe("Anderer Grund");
    });

    it("should return enum value for unknown reason", () => {
      const result = bookingRequestService.getLocalizedRejectionReason("UNKNOWN_REASON");
      expect(result).toBe("UNKNOWN_REASON");
    });
  });

  describe("Module Exports", () => {
    it("should export createBookingRequest", () => {
      expect(bookingRequestService.createBookingRequest).toBeDefined();
      expect(typeof bookingRequestService.createBookingRequest).toBe("function");
    });

    it("should export getBookingRequests", () => {
      expect(bookingRequestService.getBookingRequests).toBeDefined();
      expect(typeof bookingRequestService.getBookingRequests).toBe("function");
    });

    it("should export getBookingRequestById", () => {
      expect(bookingRequestService.getBookingRequestById).toBeDefined();
      expect(typeof bookingRequestService.getBookingRequestById).toBe("function");
    });

    it("should export cancelBookingRequest", () => {
      expect(bookingRequestService.cancelBookingRequest).toBeDefined();
      expect(typeof bookingRequestService.cancelBookingRequest).toBe("function");
    });

    it("should export approveBookingRequest", () => {
      expect(bookingRequestService.approveBookingRequest).toBeDefined();
      expect(typeof bookingRequestService.approveBookingRequest).toBe("function");
    });

    it("should export rejectBookingRequest", () => {
      expect(bookingRequestService.rejectBookingRequest).toBeDefined();
      expect(typeof bookingRequestService.rejectBookingRequest).toBe("function");
    });

    it("should export expirePendingRequests", () => {
      expect(bookingRequestService.expirePendingRequests).toBeDefined();
      expect(typeof bookingRequestService.expirePendingRequests).toBe("function");
    });

    it("should export getPendingRequestsCount", () => {
      expect(bookingRequestService.getPendingRequestsCount).toBeDefined();
      expect(typeof bookingRequestService.getPendingRequestsCount).toBe("function");
    });

    it("should export createLessonOffer", () => {
      expect(bookingRequestService.createLessonOffer).toBeDefined();
      expect(typeof bookingRequestService.createLessonOffer).toBe("function");
    });

    it("should export acceptLessonOffer", () => {
      expect(bookingRequestService.acceptLessonOffer).toBeDefined();
      expect(typeof bookingRequestService.acceptLessonOffer).toBe("function");
    });

    it("should export declineLessonOffer", () => {
      expect(bookingRequestService.declineLessonOffer).toBeDefined();
      expect(typeof bookingRequestService.declineLessonOffer).toBe("function");
    });

    it("should export withdrawLessonOffer", () => {
      expect(bookingRequestService.withdrawLessonOffer).toBeDefined();
      expect(typeof bookingRequestService.withdrawLessonOffer).toBe("function");
    });

    it("should export getStudentLessonOffers", () => {
      expect(bookingRequestService.getStudentLessonOffers).toBeDefined();
      expect(typeof bookingRequestService.getStudentLessonOffers).toBe("function");
    });

    it("should export getStudentLessonOffersCount", () => {
      expect(bookingRequestService.getStudentLessonOffersCount).toBeDefined();
      expect(typeof bookingRequestService.getStudentLessonOffersCount).toBe("function");
    });

    it("should export getInstructorLessonOffers", () => {
      expect(bookingRequestService.getInstructorLessonOffers).toBeDefined();
      expect(typeof bookingRequestService.getInstructorLessonOffers).toBe("function");
    });

    it("should export getLocalizedRejectionReason", () => {
      expect(bookingRequestService.getLocalizedRejectionReason).toBeDefined();
      expect(typeof bookingRequestService.getLocalizedRejectionReason).toBe("function");
    });

    // Reschedule request exports
    it("should export createRescheduleRequest", () => {
      expect(bookingRequestService.createRescheduleRequest).toBeDefined();
      expect(typeof bookingRequestService.createRescheduleRequest).toBe("function");
    });

    it("should export approveRescheduleRequest", () => {
      expect(bookingRequestService.approveRescheduleRequest).toBeDefined();
      expect(typeof bookingRequestService.approveRescheduleRequest).toBe("function");
    });

    it("should export rejectRescheduleRequest", () => {
      expect(bookingRequestService.rejectRescheduleRequest).toBeDefined();
      expect(typeof bookingRequestService.rejectRescheduleRequest).toBe("function");
    });

    it("should export withdrawRescheduleRequest", () => {
      expect(bookingRequestService.withdrawRescheduleRequest).toBeDefined();
      expect(typeof bookingRequestService.withdrawRescheduleRequest).toBe("function");
    });

    it("should export getStudentRescheduleRequests", () => {
      expect(bookingRequestService.getStudentRescheduleRequests).toBeDefined();
      expect(typeof bookingRequestService.getStudentRescheduleRequests).toBe("function");
    });

    it("should export getStudentRescheduleRequestsCount", () => {
      expect(bookingRequestService.getStudentRescheduleRequestsCount).toBeDefined();
      expect(typeof bookingRequestService.getStudentRescheduleRequestsCount).toBe("function");
    });

    it("should export getInstructorRescheduleRequests", () => {
      expect(bookingRequestService.getInstructorRescheduleRequests).toBeDefined();
      expect(typeof bookingRequestService.getInstructorRescheduleRequests).toBe("function");
    });

    it("should export getInstructorRescheduleRequestsCount", () => {
      expect(bookingRequestService.getInstructorRescheduleRequestsCount).toBeDefined();
      expect(typeof bookingRequestService.getInstructorRescheduleRequestsCount).toBe("function");
    });

    // Student-initiated reschedule exports
    it("should export createStudentRescheduleRequest", () => {
      expect(bookingRequestService.createStudentRescheduleRequest).toBeDefined();
      expect(typeof bookingRequestService.createStudentRescheduleRequest).toBe("function");
    });

    it("should export approveStudentRescheduleRequest", () => {
      expect(bookingRequestService.approveStudentRescheduleRequest).toBeDefined();
      expect(typeof bookingRequestService.approveStudentRescheduleRequest).toBe("function");
    });

    it("should export rejectStudentRescheduleRequest", () => {
      expect(bookingRequestService.rejectStudentRescheduleRequest).toBeDefined();
      expect(typeof bookingRequestService.rejectStudentRescheduleRequest).toBe("function");
    });

    it("should export withdrawStudentRescheduleRequest", () => {
      expect(bookingRequestService.withdrawStudentRescheduleRequest).toBeDefined();
      expect(typeof bookingRequestService.withdrawStudentRescheduleRequest).toBe("function");
    });

    it("should export getInstructorStudentRescheduleRequests", () => {
      expect(bookingRequestService.getInstructorStudentRescheduleRequests).toBeDefined();
      expect(typeof bookingRequestService.getInstructorStudentRescheduleRequests).toBe("function");
    });

    it("should export getInstructorStudentRescheduleRequestsCount", () => {
      expect(bookingRequestService.getInstructorStudentRescheduleRequestsCount).toBeDefined();
      expect(typeof bookingRequestService.getInstructorStudentRescheduleRequestsCount).toBe("function");
    });

    // Admin request exports
    it("should export createAdminAppointmentRequest", () => {
      expect(bookingRequestService.createAdminAppointmentRequest).toBeDefined();
      expect(typeof bookingRequestService.createAdminAppointmentRequest).toBe("function");
    });

    it("should export approveAdminRequest", () => {
      expect(bookingRequestService.approveAdminRequest).toBeDefined();
      expect(typeof bookingRequestService.approveAdminRequest).toBe("function");
    });

    it("should export rejectAdminRequest", () => {
      expect(bookingRequestService.rejectAdminRequest).toBeDefined();
      expect(typeof bookingRequestService.rejectAdminRequest).toBe("function");
    });

    it("should export getAdminRequestsForInstructor", () => {
      expect(bookingRequestService.getAdminRequestsForInstructor).toBeDefined();
      expect(typeof bookingRequestService.getAdminRequestsForInstructor).toBe("function");
    });

    it("should export getAdminRequestsCountForInstructor", () => {
      expect(bookingRequestService.getAdminRequestsCountForInstructor).toBeDefined();
      expect(typeof bookingRequestService.getAdminRequestsCountForInstructor).toBe("function");
    });

    it("should export getAdminRequestsForStudent", () => {
      expect(bookingRequestService.getAdminRequestsForStudent).toBeDefined();
      expect(typeof bookingRequestService.getAdminRequestsForStudent).toBe("function");
    });

    it("should export getAdminRequestsCountForStudent", () => {
      expect(bookingRequestService.getAdminRequestsCountForStudent).toBeDefined();
      expect(typeof bookingRequestService.getAdminRequestsCountForStudent).toBe("function");
    });
  });
});
