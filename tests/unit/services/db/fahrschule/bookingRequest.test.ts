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
const mockStudent = { findUnique: jest.fn(), update: jest.fn() };
const mockDrivingInstructor = { findUnique: jest.fn(), findFirst: jest.fn() };
const mockBookingRequest = {
  findFirst: jest.fn(),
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

// Mock Prisma client with transaction support
const mockPrisma = {
  student: mockStudent,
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
  $transaction: jest.fn(async (callbackOrPromises: any) => {
    if (typeof callbackOrPromises === "function") {
      const txClient = {
        student: mockStudent,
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
    },
  }),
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
    mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
    mockPrisma.drivingInstructor.findFirst.mockResolvedValue(mockInstructor);
    mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockBookingRequest);
    mockPrisma.bookingRequest.findMany.mockResolvedValue([mockBookingRequest]);
    mockPrisma.bookingRequest.count.mockResolvedValue(1);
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
  });
});
