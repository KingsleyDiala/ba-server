/**
 * Lesson Offer Service Unit Tests
 *
 * Comprehensive tests for instructor-initiated lesson offer functionality:
 * - createLessonOffer - Instructor creates a lesson offer for a student
 * - acceptLessonOffer - Student accepts a lesson offer
 * - declineLessonOffer - Student declines a lesson offer
 * - withdrawLessonOffer - Instructor withdraws their offer
 * - getStudentLessonOffers - Get all pending offers for a student
 * - getStudentLessonOffersCount - Count pending offers for a student
 * - getInstructorLessonOffers - Get all offers created by an instructor
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma models
const mockStudentModel = {
  findUnique: jest.fn(),
  findFirst: jest.fn(),
  update: jest.fn(),
};
const mockDrivingInstructor = {
  findUnique: jest.fn(),
  findFirst: jest.fn(),
};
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
const mockTrainingInvoice = {
  create: jest.fn(),
  findFirst: jest.fn(),
  findUnique: jest.fn(),
  update: jest.fn(),
};
const mockInvoiceLineItems = { create: jest.fn(), findMany: jest.fn() };
const mockInvoiceAuditLog = { create: jest.fn() };
const mockCreditTransaction = { create: jest.fn() };
const mockNotification = { create: jest.fn() };
const mockClass = { findFirst: jest.fn(), findUnique: jest.fn() };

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
      title: "Withdrawn",
      body: "Test",
      data: {},
    }),
  },
}));

// Mock booking notification helper
const mockCreateNewLessonOfferNotification = jest.fn().mockResolvedValue(undefined);
const mockCreateLessonOfferAcceptedNotification = jest.fn().mockResolvedValue(undefined);
const mockCreateLessonOfferDeclinedNotification = jest.fn().mockResolvedValue(undefined);
const mockCreateLessonOfferWithdrawnNotification = jest.fn().mockResolvedValue(undefined);

jest.unstable_mockModule("../../../../../src/services/booking-notification-helper.js", () => ({
  createNewBookingRequestNotification: jest.fn().mockResolvedValue(undefined),
  createBookingApprovedNotification: jest.fn().mockResolvedValue(undefined),
  createBookingRejectedNotification: jest.fn().mockResolvedValue(undefined),
  createBookingCancelledNotification: jest.fn().mockResolvedValue(undefined),
  createNewLessonOfferNotification: mockCreateNewLessonOfferNotification,
  createLessonOfferAcceptedNotification: mockCreateLessonOfferAcceptedNotification,
  createLessonOfferDeclinedNotification: mockCreateLessonOfferDeclinedNotification,
  createLessonOfferWithdrawnNotification: mockCreateLessonOfferWithdrawnNotification,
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
const mockGetLessonTypeRestrictions = jest.fn().mockResolvedValue([]);
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/availabilityOverride.js",
  () => ({
    getLessonTypeRestrictions: mockGetLessonTypeRestrictions,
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
      vehicleUnavailableDay: () => "Fahrzeug nicht verfügbar an diesem Tag",
      theoryOnlyDay: () => "An diesem Tag nur Theorieunterricht möglich",
      vehicleRequired: (type: string) => `Fahrzeug für ${type} erforderlich`,
      vehicleNotOwned: () => "Dieses Fahrzeug gehört nicht zu Ihnen",
      vehicleAlreadyBooked: () => "Fahrzeug bereits gebucht",
      translateLessonType: (type: string) => type,
    },
    validation: {
      recordNotFound: (entity: string) => `${entity} nicht gefunden`,
    },
    custom: (key: string, options?: any) => `${key}${options ? ` (${JSON.stringify(options)})` : ""}`,
  }),

  serviceMessages: {} as any,
}));

// Mock document validation helper
const mockValidateStudentDocumentsForActivity = jest.fn().mockResolvedValue(undefined);
jest.unstable_mockModule("../../../../../src/utils/document-validation-helper.js", () => ({
  validateStudentDocumentsForActivity: mockValidateStudentDocumentsForActivity,
}));

// Mock company settings
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getBillingTiming: jest.fn().mockResolvedValue("IMMEDIATE"),
}));

// Mock appointment invoice service
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/appointmentInvoiceService.js",
  () => ({
    createAppointmentInvoice: jest.fn().mockResolvedValue({
      invoice_id: "invoice-1",
      invoice_number: "INV-001",
    }),
    createAppointmentInvoiceWithTx: jest.fn().mockResolvedValue({
      invoice_id: "invoice-1",
      invoice_number: "INV-001",
    }),
  })
);

// Mock email service
jest.unstable_mockModule("../../../../../src/services/email/appointmentEmailService.js", () => ({
  sendAppointmentConfirmationEmail: jest.fn().mockResolvedValue(undefined),
}));

// Mock config
jest.unstable_mockModule("../../../../../src/config/lesson-types.js", () => ({
  lessonTypeRequiresVehicle: jest.fn((type: string) => {
    return ["NORMAL", "SPECIAL", "EXAM"].includes(type);
  }),
  RejectionReasonType: {
    OTHER: "OTHER",
    SCHEDULE_CONFLICT: "SCHEDULE_CONFLICT",
    NOT_AVAILABLE: "NOT_AVAILABLE",
  },
}));

// Test fixtures
const mockStudent = {
  id: "student-1",
  first_name: "Max",
  last_name: "Mustermann",
  email: "max@test.de",
  telephone: "0123456789",
  image: null,
  benefactors: [],
  branch: { payment_timing: "IMMEDIATE" },
};

const mockInstructor = {
  id: "instructor-1",
  first_name: "Hans",
  last_name: "Fahrlehrer",
  email: "hans@test.de",
  image: null,
};

const mockMockBookingRequestBase = {
  id: "br-1",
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
  created_at: new Date(),
  updated_at: new Date(),
};

describe("Lesson Offer Service", () => {
  let lessonOfferService: any;

  beforeAll(async () => {
    lessonOfferService = await import(
      "../../../../../src/services/db/fahrschule/bookingRequest.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Restore $transaction implementation after clearAllMocks
    mockPrisma.$transaction.mockImplementation(async (callbackOrPromises: any) => {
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
    });
    // Reset default mock implementations
    mockCheckAppointmentConflicts.mockResolvedValue({
      hasConflict: false,
      conflicts: [],
    });
    mockCheckVehicleBelongsToInstructor.mockResolvedValue(true);
    mockIsVehicleAvailable.mockResolvedValue(true);
    mockGetLessonTypeRestrictions.mockResolvedValue([]);
    mockValidateStudentDocumentsForActivity.mockResolvedValue(undefined);
    mockPrisma.account.findFirst.mockResolvedValue({ id: "account-1" });
    mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
    mockTrainingHours.findFirst.mockResolvedValue({ id: "th-1", class_id: "class-B", product_id: "product-1", mins_per_hour: 45 });
  });

  // ===========================================================================
  // createLessonOffer Tests
  // ===========================================================================
  describe("createLessonOffer", () => {
    const futureStart = new Date(Date.now() + 3 * 60 * 60 * 1000); // 3 hours from now
    const futureEnd = new Date(Date.now() + 4 * 60 * 60 * 1000); // 4 hours from now

    const validOfferData = {
      instructor_id: "instructor-1",
      student_id: "student-1",
      class_id: "class-B",
      product_id: "product-1",
      lesson_type: "NORMAL",
      requested_start: futureStart,
      requested_end: futureEnd,
      price: 100,
      vehicle_id: "vehicle-1",
    };

    describe("Success cases", () => {
      it("should create a lesson offer with all required fields", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
        mockPrisma.bookingRequest.create.mockResolvedValue({
          ...mockMockBookingRequestBase,
          ...validOfferData,
          initiated_by: "INSTRUCTOR",
        });

        const result = await lessonOfferService.createLessonOffer(validOfferData);

        expect(result.initiated_by).toBe("INSTRUCTOR");
        expect(result.status).toBe("PENDING");
      });

      it("should derive lesson type from product category when not provided", async () => {
        const offerWithoutLessonType = {
          ...validOfferData,
          lesson_type: undefined,
        };

        mockPrisma.priceListEntryType.findUnique.mockResolvedValue({
          id: "product-1",
          category: "PRACTICE",
        });
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

        let capturedData: any;
        mockPrisma.bookingRequest.create.mockImplementation((args: any) => {
          capturedData = args.data;
          return {
            ...mockMockBookingRequestBase,
            lesson_type: "NORMAL",
            initiated_by: "INSTRUCTOR",
          };
        });

        await lessonOfferService.createLessonOffer(offerWithoutLessonType);

        expect(capturedData.lesson_type).toBe("NORMAL");
      });

      it("should create offer without vehicle for THEORY lesson type", async () => {
        const theoryOffer = {
          ...validOfferData,
          lesson_type: "THEORY",
          vehicle_id: undefined,
        };

        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
        mockPrisma.bookingRequest.create.mockResolvedValue({
          ...mockMockBookingRequestBase,
          ...theoryOffer,
          initiated_by: "INSTRUCTOR",
        });

        const result = await lessonOfferService.createLessonOffer(theoryOffer);

        expect(result.initiated_by).toBe("INSTRUCTOR");
      });

      it("should set expiry time to 1 hour before lesson start", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

        let capturedData: any;
        mockPrisma.bookingRequest.create.mockImplementation((args: any) => {
          capturedData = args.data;
          return { ...mockMockBookingRequestBase, initiated_by: "INSTRUCTOR" };
        });

        await lessonOfferService.createLessonOffer(validOfferData);

        const expectedExpiry = new Date(futureStart.getTime() - 60 * 60 * 1000);
        const diff = Math.abs(capturedData.expires_at.getTime() - expectedExpiry.getTime());
        expect(diff).toBeLessThan(60000); // 1 minute tolerance
      });

      it("should include optional pickup location and notes", async () => {
        const offerWithExtras = {
          ...validOfferData,
          pickup_location: "Am Hauptbahnhof",
          notes: "Bitte pünktlich sein",
        };

        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

        let capturedData: any;
        mockPrisma.bookingRequest.create.mockImplementation((args: any) => {
          capturedData = args.data;
          return { ...mockMockBookingRequestBase, ...offerWithExtras };
        });

        await lessonOfferService.createLessonOffer(offerWithExtras);

        expect(capturedData.pickup_location).toBe("Am Hauptbahnhof");
        expect(capturedData.notes).toBe("Bitte pünktlich sein");
      });

      it("should send push notification to student", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
        mockPrisma.bookingRequest.create.mockResolvedValue({
          ...mockMockBookingRequestBase,
          initiated_by: "INSTRUCTOR",
        });

        await lessonOfferService.createLessonOffer(validOfferData);

        expect(mockPrisma.account.findFirst).toHaveBeenCalled();
      });
    });

    describe("Validation errors", () => {
      it("should throw error when lesson is less than 1 hour away", async () => {
        const tooSoonOffer = {
          ...validOfferData,
          requested_start: new Date(Date.now() + 30 * 60 * 1000), // 30 minutes
          requested_end: new Date(Date.now() + 90 * 60 * 1000),
        };

        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

        await expect(lessonOfferService.createLessonOffer(tooSoonOffer)).rejects.toThrow(
          /mindestens 1 Stunde/
        );
      });

      it("should throw error when vehicle not owned by instructor", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
        mockCheckVehicleBelongsToInstructor.mockResolvedValue(false);

        await expect(lessonOfferService.createLessonOffer(validOfferData)).rejects.toThrow(
          /gehört nicht/
        );
      });

      it("should throw error when vehicle is already booked", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
        mockCheckVehicleBelongsToInstructor.mockResolvedValue(true);
        mockIsVehicleAvailable.mockResolvedValue(false);

        await expect(lessonOfferService.createLessonOffer(validOfferData)).rejects.toThrow(
          /gebucht/
        );
      });

      it("should throw error when vehicle is required but not provided", async () => {
        const offerWithoutVehicle = {
          ...validOfferData,
          lesson_type: "NORMAL",
          vehicle_id: undefined,
        };

        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

        await expect(lessonOfferService.createLessonOffer(offerWithoutVehicle)).rejects.toThrow(
          /Fahrzeug.*erforderlich/
        );
      });

      it("should throw error when student documents are not signed", async () => {
        mockValidateStudentDocumentsForActivity.mockRejectedValue(
          new Error("Documents not signed")
        );

        await expect(lessonOfferService.createLessonOffer(validOfferData)).rejects.toThrow(
          /Documents not signed/
        );
      });
    });

    describe("Conflict detection", () => {
      it("should throw error when pending request exists for same time", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue({
          id: "existing-request",
          status: "PENDING",
        });

        await expect(lessonOfferService.createLessonOffer(validOfferData)).rejects.toThrow(
          /ausstehende Anfrage/
        );
      });

      it("should throw error when appointment exists for same time", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue({
          id: "existing-appt",
          status: "PLANNED",
        });

        await expect(lessonOfferService.createLessonOffer(validOfferData)).rejects.toThrow(
          /bereits einen Termin/
        );
      });

      it("should throw error when appointment conflicts are detected", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);
        mockCheckAppointmentConflicts.mockResolvedValue({
          hasConflict: true,
          conflicts: [{ type: "instructor", description: "Instructor busy" }],
        });

        await expect(lessonOfferService.createLessonOffer(validOfferData)).rejects.toThrow(
          /Terminkonflikt/
        );
      });
    });

    describe("Lesson type restrictions", () => {
      it("should throw error when lesson type is blocked on that day", async () => {
        mockGetLessonTypeRestrictions.mockResolvedValue([
          {
            blocked_lesson_types: ["NORMAL"],
            block_reason: "VEHICLE_UNAVAILABLE",
          },
        ]);

        await expect(lessonOfferService.createLessonOffer(validOfferData)).rejects.toThrow(
          /nicht verfügbar/
        );
      });

      it("should throw error for theory-only days", async () => {
        mockGetLessonTypeRestrictions.mockResolvedValue([
          {
            blocked_lesson_types: ["NORMAL", "SPECIAL"],
            block_reason: "THEORY_ONLY",
          },
        ]);

        await expect(lessonOfferService.createLessonOffer(validOfferData)).rejects.toThrow(
          /Theorieunterricht/
        );
      });
    });
  });

  // ===========================================================================
  // acceptLessonOffer Tests
  // ===========================================================================
  describe("acceptLessonOffer", () => {
    const mockLessonOffer = {
      ...mockMockBookingRequestBase,
      student: {
        ...mockStudent,
        benefactors: [],
        branch: { payment_timing: "IMMEDIATE" },
      },
      instructor: mockInstructor,
      class: { id: "class-B", name: "B" },
    };

    describe("Success cases", () => {
      it("should accept lesson offer and create appointment", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
        mockPrisma.trainingAppointment.create.mockResolvedValue({
          id: "appt-1",
          status: "PLANNED",
        });
        mockPrisma.bookingRequest.updateMany.mockResolvedValue({ count: 1 });
        mockPrisma.bookingRequest.findUniqueOrThrow.mockResolvedValue({
          ...mockLessonOffer,
          status: "APPROVED",
          appointment_id: "appt-1",
        });

        const result = await lessonOfferService.acceptLessonOffer("offer-1", "student-1");

        expect(result.status).toBe("APPROVED");
        expect(result.appointment_id).toBe("appt-1");
      });

      it("should set appointment status to PLANNED", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);

        let capturedAppointmentData: any;
        mockPrisma.trainingAppointment.create.mockImplementation((args: any) => {
          capturedAppointmentData = args.data;
          return { id: "appt-1", status: "PLANNED" };
        });
        mockPrisma.bookingRequest.updateMany.mockResolvedValue({ count: 1 });
        mockPrisma.bookingRequest.findUniqueOrThrow.mockResolvedValue({
          ...mockLessonOffer,
          status: "APPROVED",
        });

        await lessonOfferService.acceptLessonOffer("offer-1", "student-1");

        expect(capturedAppointmentData.status).toBe("PLANNED");
      });

      it("should include pickup location in appointment notes", async () => {
        const offerWithPickup = {
          ...mockLessonOffer,
          pickup_location: "Hauptbahnhof",
          notes: "Additional notes",
        };
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(offerWithPickup);

        let capturedAppointmentData: any;
        mockPrisma.trainingAppointment.create.mockImplementation((args: any) => {
          capturedAppointmentData = args.data;
          return { id: "appt-1", status: "PLANNED" };
        });
        mockPrisma.bookingRequest.updateMany.mockResolvedValue({ count: 1 });
        mockPrisma.bookingRequest.findUniqueOrThrow.mockResolvedValue({
          ...offerWithPickup,
          status: "APPROVED",
        });

        await lessonOfferService.acceptLessonOffer("offer-1", "student-1");

        expect(capturedAppointmentData.notes).toContain("Abholort: Hauptbahnhof");
        expect(capturedAppointmentData.notes).toContain("Additional notes");
      });

      it("should send notification to instructor on acceptance", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
        mockPrisma.trainingAppointment.create.mockResolvedValue({ id: "appt-1" });
        mockPrisma.bookingRequest.updateMany.mockResolvedValue({ count: 1 });
        mockPrisma.bookingRequest.findUniqueOrThrow.mockResolvedValue({
          ...mockLessonOffer,
          status: "APPROVED",
        });

        await lessonOfferService.acceptLessonOffer("offer-1", "student-1");

        // Verify account lookup for notification
        expect(mockPrisma.account.findFirst).toHaveBeenCalled();
      });
    });

    describe("Error cases", () => {
      it("should throw error when offer not found", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

        await expect(
          lessonOfferService.acceptLessonOffer("non-existent", "student-1")
        ).rejects.toThrow(/nicht gefunden|nicht mehr verfügbar/);
      });

      it("should throw error when offer has expired", async () => {
        const expiredOffer = {
          ...mockLessonOffer,
          expires_at: new Date(Date.now() - 60 * 60 * 1000), // 1 hour ago
        };
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(expiredOffer);

        await expect(
          lessonOfferService.acceptLessonOffer("offer-1", "student-1")
        ).rejects.toThrow(/abgelaufen/);
      });

      it("should throw error when student ID does not match", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

        await expect(
          lessonOfferService.acceptLessonOffer("offer-1", "wrong-student")
        ).rejects.toThrow();
      });

      it("should throw error when appointment conflicts arise", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
        mockCheckAppointmentConflicts.mockResolvedValue({
          hasConflict: true,
          conflicts: [{ type: "instructor", description: "Instructor now busy" }],
        });

        await expect(
          lessonOfferService.acceptLessonOffer("offer-1", "student-1")
        ).rejects.toThrow(/Terminkonflikt/);
      });

      it("should throw error when student documents have changed", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
        mockValidateStudentDocumentsForActivity.mockRejectedValue(
          new Error("Documents no longer valid")
        );

        await expect(
          lessonOfferService.acceptLessonOffer("offer-1", "student-1")
        ).rejects.toThrow(/Documents no longer valid/);
      });
    });

    describe("Query validation", () => {
      it("should only accept INSTRUCTOR-initiated offers", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

        await lessonOfferService.acceptLessonOffer("offer-1", "student-1").catch(() => {});

        expect(mockPrisma.bookingRequest.findFirst).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              initiated_by: "INSTRUCTOR",
            }),
          })
        );
      });

      it("should only accept PENDING offers", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

        await lessonOfferService.acceptLessonOffer("offer-1", "student-1").catch(() => {});

        expect(mockPrisma.bookingRequest.findFirst).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              status: "PENDING",
            }),
          })
        );
      });
    });
  });

  // ===========================================================================
  // declineLessonOffer Tests
  // ===========================================================================
  describe("declineLessonOffer", () => {
    const mockLessonOffer = {
      ...mockMockBookingRequestBase,
      student: mockStudent,
      instructor: mockInstructor,
    };

    describe("Success cases", () => {
      it("should decline lesson offer with reason", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
        mockPrisma.bookingRequest.update.mockResolvedValue({
          ...mockLessonOffer,
          status: "REJECTED",
          rejection_reason: "Ich bin an dem Tag nicht verfügbar",
        });

        const result = await lessonOfferService.declineLessonOffer(
          "offer-1",
          "student-1",
          "Ich bin an dem Tag nicht verfügbar"
        );

        expect(result.status).toBe("REJECTED");
        expect(result.rejection_reason).toBe("Ich bin an dem Tag nicht verfügbar");
      });

      it("should use default rejection reason when not provided", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
        mockPrisma.bookingRequest.update.mockResolvedValue({
          ...mockLessonOffer,
          status: "REJECTED",
          rejection_reason: "Vom Fahrschüler abgelehnt",
        });

        await lessonOfferService.declineLessonOffer("offer-1", "student-1");

        expect(mockPrisma.bookingRequest.update).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              rejection_reason: "Vom Fahrschüler abgelehnt",
            }),
          })
        );
      });

      it("should set responded_at timestamp", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);

        let capturedData: any;
        mockPrisma.bookingRequest.update.mockImplementation((args: any) => {
          capturedData = args.data;
          return { ...mockLessonOffer, status: "REJECTED" };
        });

        await lessonOfferService.declineLessonOffer("offer-1", "student-1");

        expect(capturedData.responded_at).toBeInstanceOf(Date);
      });

      it("should send notification to instructor", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
        mockPrisma.bookingRequest.update.mockResolvedValue({
          ...mockLessonOffer,
          status: "REJECTED",
        });

        await lessonOfferService.declineLessonOffer("offer-1", "student-1");

        expect(mockPrisma.account.findFirst).toHaveBeenCalled();
      });
    });

    describe("Error cases", () => {
      it("should throw error when offer not found", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

        await expect(
          lessonOfferService.declineLessonOffer("non-existent", "student-1")
        ).rejects.toThrow(/nicht gefunden|nicht mehr verfügbar/);
      });

      it("should only decline INSTRUCTOR-initiated offers", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

        await lessonOfferService.declineLessonOffer("offer-1", "student-1").catch(() => {});

        expect(mockPrisma.bookingRequest.findFirst).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              initiated_by: "INSTRUCTOR",
            }),
          })
        );
      });
    });
  });

  // ===========================================================================
  // withdrawLessonOffer Tests
  // ===========================================================================
  describe("withdrawLessonOffer", () => {
    const mockLessonOffer = {
      ...mockMockBookingRequestBase,
      student: mockStudent,
      instructor: mockInstructor,
    };

    describe("Success cases", () => {
      it("should withdraw pending lesson offer", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
        mockPrisma.bookingRequest.update.mockResolvedValue({
          ...mockLessonOffer,
          status: "CANCELLED",
          rejection_reason: "Vom Fahrlehrer zurückgezogen",
        });

        const result = await lessonOfferService.withdrawLessonOffer("offer-1", "instructor-1");

        expect(result.status).toBe("CANCELLED");
        expect(result.rejection_reason).toBe("Vom Fahrlehrer zurückgezogen");
      });

      it("should set responded_at timestamp", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);

        let capturedData: any;
        mockPrisma.bookingRequest.update.mockImplementation((args: any) => {
          capturedData = args.data;
          return { ...mockLessonOffer, status: "CANCELLED" };
        });

        await lessonOfferService.withdrawLessonOffer("offer-1", "instructor-1");

        expect(capturedData.responded_at).toBeInstanceOf(Date);
      });

      it("should send notification to student", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(mockLessonOffer);
        mockPrisma.bookingRequest.update.mockResolvedValue({
          ...mockLessonOffer,
          status: "CANCELLED",
        });

        await lessonOfferService.withdrawLessonOffer("offer-1", "instructor-1");

        expect(mockPrisma.account.findFirst).toHaveBeenCalled();
      });
    });

    describe("Error cases", () => {
      it("should throw error when offer not found", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

        await expect(
          lessonOfferService.withdrawLessonOffer("non-existent", "instructor-1")
        ).rejects.toThrow(/nicht gefunden|nicht mehr verfügbar/);
      });

      it("should only allow instructor to withdraw their own offers", async () => {
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);

        await lessonOfferService.withdrawLessonOffer("offer-1", "instructor-1").catch(() => {});

        expect(mockPrisma.bookingRequest.findFirst).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              instructor_id: "instructor-1",
              initiated_by: "INSTRUCTOR",
            }),
          })
        );
      });
    });
  });

  // ===========================================================================
  // getStudentLessonOffers Tests
  // ===========================================================================
  describe("getStudentLessonOffers", () => {
    describe("Success cases", () => {
      it("should return pending lesson offers for student", async () => {
        const mockOffers = [
          {
            ...mockMockBookingRequestBase,
            expires_at: new Date(Date.now() + 60 * 60 * 1000),
          },
        ];
        mockPrisma.bookingRequest.findMany.mockResolvedValue(mockOffers);
        mockPrisma.bookingRequest.count.mockResolvedValue(1);

        const result = await lessonOfferService.getStudentLessonOffers("student-1");

        expect(result.data).toHaveLength(1);
        expect(result.count).toBe(1);
      });

      it("should return empty array when no offers exist", async () => {
        mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
        mockPrisma.bookingRequest.count.mockResolvedValue(0);

        const result = await lessonOfferService.getStudentLessonOffers("student-1");

        expect(result.data).toHaveLength(0);
        expect(result.count).toBe(0);
      });

      it("should order offers by requested_start ascending", async () => {
        mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
        mockPrisma.bookingRequest.count.mockResolvedValue(0);

        await lessonOfferService.getStudentLessonOffers("student-1");

        expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            orderBy: { requested_start: "asc" },
          })
        );
      });

      it("should include related entities in response", async () => {
        mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
        mockPrisma.bookingRequest.count.mockResolvedValue(0);

        await lessonOfferService.getStudentLessonOffers("student-1");

        expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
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

    describe("Query filters", () => {
      it("should filter by INSTRUCTOR initiated_by", async () => {
        mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
        mockPrisma.bookingRequest.count.mockResolvedValue(0);

        await lessonOfferService.getStudentLessonOffers("student-1");

        expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              initiated_by: "INSTRUCTOR",
            }),
          })
        );
      });

      it("should filter by PENDING status", async () => {
        mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
        mockPrisma.bookingRequest.count.mockResolvedValue(0);

        await lessonOfferService.getStudentLessonOffers("student-1");

        expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              status: "PENDING",
            }),
          })
        );
      });

      it("should only return non-expired offers", async () => {
        mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
        mockPrisma.bookingRequest.count.mockResolvedValue(0);

        await lessonOfferService.getStudentLessonOffers("student-1");

        expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              expires_at: { gt: expect.any(Date) },
            }),
          })
        );
      });

      it("should exclude soft-deleted offers", async () => {
        mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
        mockPrisma.bookingRequest.count.mockResolvedValue(0);

        await lessonOfferService.getStudentLessonOffers("student-1");

        expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              deleted_at: null,
            }),
          })
        );
      });
    });
  });

  // ===========================================================================
  // getStudentLessonOffersCount Tests
  // ===========================================================================
  describe("getStudentLessonOffersCount", () => {
    it("should return count of pending offers", async () => {
      mockPrisma.bookingRequest.count.mockResolvedValue(3);

      const result = await lessonOfferService.getStudentLessonOffersCount("student-1");

      expect(result).toBe(3);
    });

    it("should return 0 when no offers exist", async () => {
      mockPrisma.bookingRequest.count.mockResolvedValue(0);

      const result = await lessonOfferService.getStudentLessonOffersCount("student-1");

      expect(result).toBe(0);
    });

    it("should only count non-expired INSTRUCTOR-initiated PENDING offers", async () => {
      await lessonOfferService.getStudentLessonOffersCount("student-1");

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
  });

  // ===========================================================================
  // getInstructorLessonOffers Tests
  // ===========================================================================
  describe("getInstructorLessonOffers", () => {
    describe("Success cases", () => {
      it("should return instructor lesson offers with counts", async () => {
        const mockOffers = [{ ...mockMockBookingRequestBase }];
        mockPrisma.bookingRequest.findMany.mockResolvedValue(mockOffers);
        mockPrisma.bookingRequest.count
          .mockResolvedValueOnce(1) // total
          .mockResolvedValueOnce(0) // pending
          .mockResolvedValueOnce(1) // approved
          .mockResolvedValueOnce(0) // rejected
          .mockResolvedValueOnce(0); // expired

        const result = await lessonOfferService.getInstructorLessonOffers("instructor-1");

        expect(result.data).toHaveLength(1);
        expect(result.total).toBe(1);
        expect(result.counts).toEqual({
          pending: 0,
          approved: 1,
          rejected: 0,
          expired: 0,
        });
      });

      it("should return empty result when no offers exist", async () => {
        mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
        mockPrisma.bookingRequest.count.mockResolvedValue(0);

        const result = await lessonOfferService.getInstructorLessonOffers("instructor-1");

        expect(result.data).toHaveLength(0);
        expect(result.total).toBe(0);
      });
    });

    describe("Status filtering", () => {
      it("should filter by single status when provided", async () => {
        mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
        mockPrisma.bookingRequest.count.mockResolvedValue(0);

        await lessonOfferService.getInstructorLessonOffers("instructor-1", {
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

      it("should filter by multiple statuses when array provided", async () => {
        mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
        mockPrisma.bookingRequest.count.mockResolvedValue(0);

        await lessonOfferService.getInstructorLessonOffers("instructor-1", {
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

    describe("Query validation", () => {
      it("should only return INSTRUCTOR-initiated offers", async () => {
        mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
        mockPrisma.bookingRequest.count.mockResolvedValue(0);

        await lessonOfferService.getInstructorLessonOffers("instructor-1");

        expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              initiated_by: "INSTRUCTOR",
            }),
          })
        );
      });

      it("should exclude soft-deleted offers", async () => {
        mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
        mockPrisma.bookingRequest.count.mockResolvedValue(0);

        await lessonOfferService.getInstructorLessonOffers("instructor-1");

        expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              deleted_at: null,
            }),
          })
        );
      });

      it("should order offers by requested_start descending", async () => {
        mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
        mockPrisma.bookingRequest.count.mockResolvedValue(0);

        await lessonOfferService.getInstructorLessonOffers("instructor-1");

        expect(mockPrisma.bookingRequest.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            orderBy: { requested_start: "desc" },
          })
        );
      });
    });
  });

  // ===========================================================================
  // Edge Cases and Boundary Conditions
  // ===========================================================================
  describe("Edge Cases", () => {
    describe("Price handling", () => {
      it("should handle zero price offers", async () => {
        const zeroPriceOffer = {
          instructor_id: "instructor-1",
          student_id: "student-1",
          class_id: "class-B",
          product_id: "product-1",
          lesson_type: "THEORY",
          requested_start: new Date(Date.now() + 3 * 60 * 60 * 1000),
          requested_end: new Date(Date.now() + 4 * 60 * 60 * 1000),
          price: 0,
        };

        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

        let capturedData: any;
        mockPrisma.bookingRequest.create.mockImplementation((args: any) => {
          capturedData = args.data;
          return { ...mockMockBookingRequestBase, price: 0 };
        });

        await lessonOfferService.createLessonOffer(zeroPriceOffer);

        expect(capturedData.price).toBe(0);
      });

      it("should handle decimal prices", async () => {
        const decimalPriceOffer = {
          instructor_id: "instructor-1",
          student_id: "student-1",
          class_id: "class-B",
          product_id: "product-1",
          lesson_type: "NORMAL",
          requested_start: new Date(Date.now() + 3 * 60 * 60 * 1000),
          requested_end: new Date(Date.now() + 4 * 60 * 60 * 1000),
          price: 99.99,
          vehicle_id: "vehicle-1",
        };

        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

        let capturedData: any;
        mockPrisma.bookingRequest.create.mockImplementation((args: any) => {
          capturedData = args.data;
          return { ...mockMockBookingRequestBase, price: 99.99 };
        });

        await lessonOfferService.createLessonOffer(decimalPriceOffer);

        expect(capturedData.price).toBe(99.99);
      });
    });

    describe("Multiple offers", () => {
      it("should handle multiple pending offers for same student", async () => {
        const mockOffers = [
          { ...mockMockBookingRequestBase, id: "offer-1" },
          { ...mockMockBookingRequestBase, id: "offer-2" },
          { ...mockMockBookingRequestBase, id: "offer-3" },
        ];
        mockPrisma.bookingRequest.findMany.mockResolvedValue(mockOffers);
        mockPrisma.bookingRequest.count.mockResolvedValue(3);

        const result = await lessonOfferService.getStudentLessonOffers("student-1");

        expect(result.data).toHaveLength(3);
        expect(result.count).toBe(3);
      });
    });

    describe("Transaction handling", () => {
      it("should use provided transaction client if available", async () => {
        const mockTxClient = {
          bookingRequest: {
            findMany: jest.fn().mockResolvedValue([]),
            count: jest.fn().mockResolvedValue(0),
          },
        };

        await lessonOfferService.getStudentLessonOffers("student-1", mockTxClient);

        expect(mockTxClient.bookingRequest.findMany).toHaveBeenCalled();
        expect(mockTxClient.bookingRequest.count).toHaveBeenCalled();
      });
    });

    describe("Expiry boundary conditions", () => {
      it("should set minimum 15 minutes expiry when lesson is close", async () => {
        // Create offer with lesson starting in 1.5 hours (expiry would be 0.5 hours)
        const nearFutureOffer = {
          instructor_id: "instructor-1",
          student_id: "student-1",
          class_id: "class-B",
          product_id: "product-1",
          lesson_type: "NORMAL",
          requested_start: new Date(Date.now() + 90 * 60 * 1000), // 1.5 hours from now
          requested_end: new Date(Date.now() + 150 * 60 * 1000),
          price: 100,
          vehicle_id: "vehicle-1",
        };

        mockPrisma.bookingRequest.findFirst.mockResolvedValue(null);
        mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

        let capturedData: any;
        mockPrisma.bookingRequest.create.mockImplementation((args: any) => {
          capturedData = args.data;
          return { ...mockMockBookingRequestBase };
        });

        await lessonOfferService.createLessonOffer(nearFutureOffer);

        // Expiry should be at least 15 minutes from now
        const fifteenMinutesFromNow = new Date(Date.now() + 15 * 60 * 1000);
        expect(capturedData.expires_at.getTime()).toBeGreaterThanOrEqual(
          fifteenMinutesFromNow.getTime() - 60000 // 1 minute tolerance
        );
      });
    });

    describe("Null handling", () => {
      it("should handle null pickup_location in appointment notes", async () => {
        const offerWithoutPickup = {
          ...mockMockBookingRequestBase,
          pickup_location: null,
          notes: "Just notes",
          student: {
            ...mockStudent,
            benefactors: [],
            branch: { payment_timing: "IMMEDIATE" },
          },
          instructor: mockInstructor,
          class: { id: "class-B", name: "B" },
        };
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(offerWithoutPickup);

        let capturedData: any;
        mockPrisma.trainingAppointment.create.mockImplementation((args: any) => {
          capturedData = args.data;
          return { id: "appt-1" };
        });
        mockPrisma.bookingRequest.update.mockResolvedValue({
          ...offerWithoutPickup,
          status: "APPROVED",
        });

        await lessonOfferService.acceptLessonOffer("offer-1", "student-1");

        expect(capturedData.notes).toBe("Just notes");
      });

      it("should handle null notes in appointment", async () => {
        const offerWithoutNotes = {
          ...mockMockBookingRequestBase,
          pickup_location: null,
          notes: null,
          student: {
            ...mockStudent,
            benefactors: [],
            branch: { payment_timing: "IMMEDIATE" },
          },
          instructor: mockInstructor,
          class: { id: "class-B", name: "B" },
        };
        mockPrisma.bookingRequest.findFirst.mockResolvedValue(offerWithoutNotes);

        let capturedData: any;
        mockPrisma.trainingAppointment.create.mockImplementation((args: any) => {
          capturedData = args.data;
          return { id: "appt-1" };
        });
        mockPrisma.bookingRequest.update.mockResolvedValue({
          ...offerWithoutNotes,
          status: "APPROVED",
        });

        await lessonOfferService.acceptLessonOffer("offer-1", "student-1");

        expect(capturedData.notes).toBeNull();
      });
    });
  });

  // ===========================================================================
  // Module Exports
  // ===========================================================================
  describe("Module exports", () => {
    it("should export createLessonOffer function", async () => {
      expect(typeof lessonOfferService.createLessonOffer).toBe("function");
    });

    it("should export acceptLessonOffer function", async () => {
      expect(typeof lessonOfferService.acceptLessonOffer).toBe("function");
    });

    it("should export declineLessonOffer function", async () => {
      expect(typeof lessonOfferService.declineLessonOffer).toBe("function");
    });

    it("should export withdrawLessonOffer function", async () => {
      expect(typeof lessonOfferService.withdrawLessonOffer).toBe("function");
    });

    it("should export getStudentLessonOffers function", async () => {
      expect(typeof lessonOfferService.getStudentLessonOffers).toBe("function");
    });

    it("should export getStudentLessonOffersCount function", async () => {
      expect(typeof lessonOfferService.getStudentLessonOffersCount).toBe("function");
    });

    it("should export getInstructorLessonOffers function", async () => {
      expect(typeof lessonOfferService.getInstructorLessonOffers).toBe("function");
    });
  });
});
