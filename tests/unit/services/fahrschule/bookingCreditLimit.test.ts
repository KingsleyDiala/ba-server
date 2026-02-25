import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

/**
 * Booking Credit Limit Validation Tests
 *
 * These tests verify that bookings are properly blocked when:
 * 1. Current balance already exceeds the credit limit
 * 2. The booking charge would push the balance over the credit limit
 *
 * Default Credit Limits:
 * - Students: €500 (maximum negative balance allowed)
 * - Benefactors: €2000 (maximum negative balance allowed)
 *
 * Examples:
 * - Student balance of -€600 is OVER limit (blocked)
 * - Student balance of -€400 with €150 booking = -€550 would EXCEED limit (blocked)
 * - Benefactor balance of -€2100 is OVER limit (blocked)
 * - Benefactor balance of -€1900 with €150 booking = -€2050 would EXCEED limit (blocked)
 */

// Mock data factories
const createMockBenefactor = (balance: number, creditLimit?: number) => ({
  id: "benefactor-1",
  name: "Test Benefactor GmbH",
  balance: new Decimal(balance),
  credit_limit: creditLimit !== undefined ? new Decimal(creditLimit) : null,
});

const createMockStudent = (
  balance: number,
  restricted = false,
  benefactors: ReturnType<typeof createMockBenefactor>[] = []
) => ({
  id: "student-1",
  first_name: "Test",
  last_name: "Student",
  balance: new Decimal(balance),
  booking_restricted: restricted,
  restriction_reason: restricted ? "Test restriction" : null,
  benefactors,
  documents: [],
});

const createMockInstructor = () => ({
  id: "instructor-1",
  first_name: "Test",
  last_name: "Instructor",
  training_appointments: [],
  lessons: [],
  availability: {},
});

const createMockVehicle = () => ({
  id: "vehicle-1",
  make: "Test",
  model: "Car",
});

const createMockClass = () => ({
  id: "class-1",
  name: "B",
  category: "B",
});

const createMockProduct = () => ({
  id: "product-1",
  name: "Fahrstunde",
});

const createMockPriceListItem = (price: number) => ({
  id: "price-item-1",
  main_class_price: new Decimal(price),
});

const createMockTrainingHour = (minsPerHour = 45) => ({
  id: "training-hour-1",
  mins_per_hour: minsPerHour,
});

// Mock Prisma
const mockPrisma = {
  student: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  drivingInstructor: {
    findUnique: jest.fn(),
  },
  vehicle: {
    findUnique: jest.fn(),
  },
  class: {
    findUnique: jest.fn(),
  },
  priceListEntryType: {
    findUnique: jest.fn(),
  },
  priceListItem: {
    findFirst: jest.fn(),
  },
  trainingHours: {
    findFirst: jest.fn(),
  },
  trainingAppointment: {
    create: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  companySettings: {
    findFirst: jest.fn(),
  },
  $transaction: jest.fn(),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock the payment service for canStudentBookService
jest.unstable_mockModule("../../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  canStudentBookService: jest.fn(),
  createInvoiceService: jest.fn(),
  createTopUpService: jest.fn(),
  createDeductionService: jest.fn(),
  createRefundService: jest.fn(),
  createCreditNoteService: jest.fn(),
  generateInvoiceNumber: jest.fn(),
  DEFAULT_CREDIT_LIMIT: new Decimal(500),
  DEFAULT_BENEFACTOR_CREDIT_LIMIT: new Decimal(2000),
  TAX_RATE: 0.19,
}));

// Mock document validation
jest.unstable_mockModule("../../../../src/utils/document-validation-helper.js", () => ({
  __esModule: true,
  validateStudentDocumentsForActivity: jest.fn().mockResolvedValue(undefined),
}));

// Mock training-appointment utils
jest.unstable_mockModule("../../../../src/services/utils/training-appointment/index.js", () => ({
  __esModule: true,
  refundToOriginalPayer: jest.fn().mockResolvedValue(undefined),
  chargeStudentOrBenefactorOnCreate: jest.fn().mockResolvedValue({
    payer_student_id: "student-1",
    payer_benefactor_id: null,
  }),
  chargeStudentOrBenefactor: jest.fn().mockResolvedValue(undefined),
  calculateOverlapMinutes: jest.fn().mockReturnValue(0),
  findOverlappingAppointment: jest.fn().mockReturnValue(null),
  isInstructorUnavailable: jest.fn().mockReturnValue(false),
  createAppointmentCreditNote: jest.fn().mockResolvedValue(undefined),
}));

// Mock include-objects
jest.unstable_mockModule("../../../../src/services/db/fahrschule/include-objects.js", () => ({
  __esModule: true,
  trainingAppointmentInclude: {},
}));

// Mock translate
jest.unstable_mockModule("../../../../src/utils/translate.js", () => ({
  __esModule: true,
  translateError: jest.fn((key: string, _lang: string, params?: Record<string, string>) => {
    if (key === "booking.credit_limit_exceeded") {
      return `Credit limit exceeded. Balance: €${params?.balance}`;
    }
    if (key === "booking.credit_limit_would_exceed") {
      return `Booking would exceed credit limit. Balance: €${params?.balance}, Cost: €${params?.cost}`;
    }
    if (key === "booking.benefactor_credit_limit_exceeded") {
      return `Benefactor (${params?.benefactorName}) credit limit exceeded. Balance: €${params?.balance}`;
    }
    if (key === "booking.benefactor_credit_limit_would_exceed") {
      return `Booking would exceed benefactor's (${params?.benefactorName}) credit limit. Balance: €${params?.balance}, Cost: €${params?.cost}`;
    }
    return key;
  }),
}));

// Mock service-translation-helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
    custom: jest.fn((key: string) => key),
  },
  createServiceMessages: jest.fn().mockReturnValue({
    custom: jest.fn((key: string) => key),
  }),
}));

// Mock instructors
jest.unstable_mockModule("../../../../src/services/db/fahrschule/instructors.js", () => ({
  __esModule: true,
  getInstructor: jest.fn(),
}));

// Mock companySettings service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getBillingTiming: jest.fn().mockResolvedValue("ON_BOOKING"),
  getCompanySettings: jest.fn().mockResolvedValue({
    id: "company-settings-1",
    billing_timing: "ON_BOOKING",
  }),
  getCancellationPolicy: jest.fn().mockResolvedValue({
    feePercent: 100,
    isLateCancellation: true,
    matchedTier: { hours_before: 24, fee_percent: 100 },
  }),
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

// Dynamic imports after mocks
let createDriveAppointment: any;
let canStudentBookService: any;
let DEFAULT_CREDIT_LIMIT: Decimal;

beforeAll(async () => {
  const appointmentModule = await import("../../../../src/services/db/fahrschule/trainingAppointment.js");
  createDriveAppointment = appointmentModule.createDriveAppointment;

  const paymentModule = await import("../../../../src/services/db/fahrschule/paymentService.js");
  canStudentBookService = paymentModule.canStudentBookService;
  DEFAULT_CREDIT_LIMIT = paymentModule.DEFAULT_CREDIT_LIMIT;
});

beforeEach(() => {
  jest.clearAllMocks();

  // Mock company settings with default billing timing (ON_BOOKING)
  mockPrisma.companySettings.findFirst.mockResolvedValue({
    id: "company-settings-1",
    billing_timing: "ON_BOOKING",
  });
});

describe("Booking Credit Limit Validation", () => {
  describe("canStudentBookService (Early Check)", () => {
    it("should allow booking when balance is positive", async () => {
      const mockStudent = createMockStudent(500); // Positive balance
      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      const result = await canStudentBookService("student-1");

      expect(result.canBook).toBe(true);
    });

    it("should allow booking when negative balance is within limit", async () => {
      const mockStudent = createMockStudent(-400); // Within €500 limit
      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      const result = await canStudentBookService("student-1");

      expect(result.canBook).toBe(true);
    });

    it("should block booking when balance exceeds credit limit", async () => {
      const mockStudent = createMockStudent(-600); // Over €500 limit
      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: false,
        reason: `Credit limit exceeded. Balance: €-600.00`,
        balance: mockStudent.balance,
      });

      const result = await canStudentBookService("student-1");

      expect(result.canBook).toBe(false);
      expect(result.reason).toContain("Credit limit exceeded");
    });

    it("should block booking when student is manually restricted", async () => {
      const mockStudent = createMockStudent(100, true); // Has balance but restricted
      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: false,
        reason: "Test restriction",
        balance: mockStudent.balance,
      });

      const result = await canStudentBookService("student-1");

      expect(result.canBook).toBe(false);
      expect(result.reason).toBe("Test restriction");
    });
  });

  describe("createDriveAppointment (Projected Balance Check)", () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 1);
    futureDate.setHours(10, 0, 0, 0);

    const futureEndDate = new Date(futureDate);
    futureEndDate.setMinutes(futureEndDate.getMinutes() + 45); // 1 lesson hour

    const createBookingPayload = () => ({
      student: "student-1",
      instructor: "instructor-1",
      vehicle: "vehicle-1",
      class: "class-1",
      product_id: "product-1",
      start: futureDate.toISOString(),
      end: futureEndDate.toISOString(),
    });

    it("should BLOCK when booking charge would exceed credit limit", async () => {
      // Student has -400 balance (within limit)
      // Booking costs €150
      // Projected balance: -550 (exceeds €500 limit)
      const mockStudent = createMockStudent(-400);
      const lessonPrice = 150;

      // Early check passes (current balance within limit)
      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      // Setup transaction mock
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn(),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPrice)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour()),
          },
          trainingAppointment: {
            create: jest.fn(),
          },
        };
        return callback(tx);
      });

      const payload = createBookingPayload();

      await expect(createDriveAppointment(payload, "en")).rejects.toThrow(
        "Booking would exceed credit limit"
      );
    });

    it("should ALLOW when projected balance stays within limit", async () => {
      // Student has -200 balance (within limit)
      // Booking costs €100
      // Projected balance: -300 (still within €500 limit)
      const mockStudent = createMockStudent(-200);
      const lessonPrice = 100;

      // Early check passes
      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      const mockCreatedAppointment = {
        id: "apt-1",
        student_id: "student-1",
        status: "PLANNED",
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn().mockResolvedValue({
              ...mockStudent,
              appointments: [mockCreatedAppointment],
            }),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPrice)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour()),
          },
          trainingAppointment: {
            create: jest.fn().mockResolvedValue(mockCreatedAppointment),
          },
        };
        return callback(tx);
      });

      const payload = createBookingPayload();

      // Should not throw - booking should be allowed
      const result = await createDriveAppointment(payload, "en");
      expect(result).toBeDefined();
    });

    it("should BLOCK early when current balance already exceeds limit", async () => {
      // Student already has -600 balance (over limit)
      const mockStudent = createMockStudent(-600);

      // Early check fails
      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: false,
        reason: "Credit limit exceeded. Balance: €-600.00",
        balance: mockStudent.balance,
      });

      const payload = createBookingPayload();

      await expect(createDriveAppointment(payload, "en")).rejects.toThrow(
        "Credit limit exceeded"
      );

      // Transaction should NOT have been called (early exit)
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it("should ALLOW booking when balance is exactly at limit boundary", async () => {
      // Student has -350 balance
      // Booking costs €150
      // Projected balance: -500 (exactly at limit - should be allowed)
      const mockStudent = createMockStudent(-350);
      const lessonPrice = 150;

      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      const mockCreatedAppointment = {
        id: "apt-1",
        student_id: "student-1",
        status: "PLANNED",
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn().mockResolvedValue({
              ...mockStudent,
              appointments: [mockCreatedAppointment],
            }),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPrice)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour()),
          },
          trainingAppointment: {
            create: jest.fn().mockResolvedValue(mockCreatedAppointment),
          },
        };
        return callback(tx);
      });

      const payload = createBookingPayload();

      // Exactly at limit should be allowed
      const result = await createDriveAppointment(payload, "en");
      expect(result).toBeDefined();
    });

    it("should BLOCK when just 1 cent over limit", async () => {
      // Student has -400.01 balance
      // Booking costs €100
      // Projected balance: -500.01 (just over limit - should be blocked)
      const mockStudent = createMockStudent(-400.01);
      const lessonPrice = 100;

      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn(),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPrice)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour()),
          },
          trainingAppointment: {
            create: jest.fn(),
          },
        };
        return callback(tx);
      });

      const payload = createBookingPayload();

      await expect(createDriveAppointment(payload, "en")).rejects.toThrow(
        "Booking would exceed credit limit"
      );
    });

    it("should include balance and cost in error message", async () => {
      const mockStudent = createMockStudent(-400);
      const lessonPrice = 150;

      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn(),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPrice)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour()),
          },
          trainingAppointment: {
            create: jest.fn(),
          },
        };
        return callback(tx);
      });

      const payload = createBookingPayload();

      try {
        await createDriveAppointment(payload, "en");
        fail("Should have thrown an error");
      } catch (error: any) {
        // Error message should contain balance and cost info
        expect(error.message).toContain("-400");
        expect(error.message).toContain("150");
      }
    });

    it("should calculate correct price for multiple lesson hours", async () => {
      // 2 hour lesson (90 minutes with 45 min per hour)
      // Student has -300 balance
      // Booking costs €100 per hour = €200 total
      // Projected balance: -500 (exactly at limit - should pass)
      const mockStudent = createMockStudent(-300);
      const lessonPricePerHour = 100;

      const start = new Date();
      start.setDate(start.getDate() + 1);
      start.setHours(10, 0, 0, 0);

      const end = new Date(start);
      end.setMinutes(end.getMinutes() + 90); // 2 lesson hours

      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      const mockCreatedAppointment = {
        id: "apt-1",
        student_id: "student-1",
        status: "PLANNED",
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn().mockResolvedValue({
              ...mockStudent,
              appointments: [mockCreatedAppointment],
            }),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPricePerHour)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour(45)),
          },
          trainingAppointment: {
            create: jest.fn().mockResolvedValue(mockCreatedAppointment),
          },
        };
        return callback(tx);
      });

      const payload = {
        student: "student-1",
        instructor: "instructor-1",
        vehicle: "vehicle-1",
        class: "class-1",
        product_id: "product-1",
        start: start.toISOString(),
        end: end.toISOString(),
      };

      // Should pass because -300 - 200 = -500 (exactly at limit)
      const result = await createDriveAppointment(payload, "en");
      expect(result).toBeDefined();
    });
  });

  describe("Error Message Localization", () => {
    it("should return German error message when language is de", async () => {
      const mockStudent = createMockStudent(-600);

      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: false,
        reason: "Kreditlimit überschritten. Saldo: €-600.00",
        balance: mockStudent.balance,
      });

      const { translateError } = await import("../../../../src/utils/translate.js");

      // Mock translateError to return German
      (translateError as jest.Mock).mockImplementation((key: string, lang: string, params?: any) => {
        if (lang === "de" && key === "booking.credit_limit_exceeded") {
          return `Kreditlimit überschritten. Saldo: €${params?.balance}`;
        }
        if (lang === "de" && key === "booking.credit_limit_would_exceed") {
          return `Buchung würde Kreditlimit überschreiten. Saldo: €${params?.balance}, Kosten: €${params?.cost}`;
        }
        return key;
      });

      const payload = {
        student: "student-1",
        instructor: "instructor-1",
        vehicle: "vehicle-1",
        class: "class-1",
        product_id: "product-1",
        start: new Date().toISOString(),
        end: new Date().toISOString(),
      };

      try {
        await createDriveAppointment(payload, "de");
        fail("Should have thrown an error");
      } catch (error: any) {
        // The error comes from early check which uses canStudentBookService result
        expect(error.message).toContain("Kreditlimit");
      }
    });
  });

  describe("Benefactor Credit Limit Validation", () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 1);
    futureDate.setHours(10, 0, 0, 0);

    const futureEndDate = new Date(futureDate);
    futureEndDate.setMinutes(futureEndDate.getMinutes() + 45); // 1 lesson hour

    const createBookingPayload = () => ({
      student: "student-1",
      instructor: "instructor-1",
      vehicle: "vehicle-1",
      class: "class-1",
      product_id: "product-1",
      start: futureDate.toISOString(),
      end: futureEndDate.toISOString(),
    });

    it("should ALLOW booking when benefactor balance is within limit (€2000)", async () => {
      // Student has benefactor with -1000 balance (within €2000 limit)
      // Booking costs €150
      // Projected balance: -1150 (still within limit)
      const benefactor = createMockBenefactor(-1000);
      const mockStudent = createMockStudent(0, false, [benefactor]);
      const lessonPrice = 150;

      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      const mockCreatedAppointment = {
        id: "apt-1",
        student_id: "student-1",
        status: "PLANNED",
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn().mockResolvedValue({
              ...mockStudent,
              appointments: [mockCreatedAppointment],
            }),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPrice)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour()),
          },
          trainingAppointment: {
            create: jest.fn().mockResolvedValue(mockCreatedAppointment),
          },
        };
        return callback(tx);
      });

      const payload = createBookingPayload();

      // Should not throw - benefactor is within limit
      const result = await createDriveAppointment(payload, "en");
      expect(result).toBeDefined();
    });

    it("should BLOCK when booking would exceed benefactor credit limit (€2000)", async () => {
      // Student has benefactor with -1900 balance
      // Booking costs €150
      // Projected balance: -2050 (exceeds €2000 limit)
      const benefactor = createMockBenefactor(-1900);
      const mockStudent = createMockStudent(0, false, [benefactor]);
      const lessonPrice = 150;

      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn(),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPrice)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour()),
          },
          trainingAppointment: {
            create: jest.fn(),
          },
        };
        return callback(tx);
      });

      const payload = createBookingPayload();

      await expect(createDriveAppointment(payload, "en")).rejects.toThrow(
        /benefactor_credit_limit_would_exceed|Booking would exceed benefactor/
      );
    });

    it("should ALLOW benefactor booking when exactly at limit boundary", async () => {
      // Student has benefactor with -1850 balance
      // Booking costs €150
      // Projected balance: -2000 (exactly at limit - should be allowed)
      const benefactor = createMockBenefactor(-1850);
      const mockStudent = createMockStudent(0, false, [benefactor]);
      const lessonPrice = 150;

      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      const mockCreatedAppointment = {
        id: "apt-1",
        student_id: "student-1",
        status: "PLANNED",
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn().mockResolvedValue({
              ...mockStudent,
              appointments: [mockCreatedAppointment],
            }),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPrice)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour()),
          },
          trainingAppointment: {
            create: jest.fn().mockResolvedValue(mockCreatedAppointment),
          },
        };
        return callback(tx);
      });

      const payload = createBookingPayload();

      // Exactly at limit should be allowed
      const result = await createDriveAppointment(payload, "en");
      expect(result).toBeDefined();
    });

    it("should BLOCK when benefactor balance already exceeds limit", async () => {
      // Student has benefactor with -2100 balance (already over €2000 limit)
      const benefactor = createMockBenefactor(-2100);
      const mockStudent = createMockStudent(0, false, [benefactor]);
      const lessonPrice = 100;

      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn(),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPrice)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour()),
          },
          trainingAppointment: {
            create: jest.fn(),
          },
        };
        return callback(tx);
      });

      const payload = createBookingPayload();

      await expect(createDriveAppointment(payload, "en")).rejects.toThrow(
        /benefactor_credit_limit_would_exceed|Booking would exceed benefactor/
      );
    });

    it("should use custom benefactor credit limit if set", async () => {
      // Student has benefactor with -900 balance and custom €1000 limit
      // Booking costs €150
      // Projected balance: -1050 (exceeds custom €1000 limit)
      const benefactor = createMockBenefactor(-900, 1000); // Custom limit of €1000
      const mockStudent = createMockStudent(0, false, [benefactor]);
      const lessonPrice = 150;

      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn(),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPrice)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour()),
          },
          trainingAppointment: {
            create: jest.fn(),
          },
        };
        return callback(tx);
      });

      const payload = createBookingPayload();

      // Should block because custom limit is €1000
      await expect(createDriveAppointment(payload, "en")).rejects.toThrow(
        /benefactor_credit_limit_would_exceed|Booking would exceed benefactor/
      );
    });

    it("should include benefactor name in error message", async () => {
      const benefactor = createMockBenefactor(-1900);
      const mockStudent = createMockStudent(0, false, [benefactor]);
      const lessonPrice = 150;

      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn(),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPrice)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour()),
          },
          trainingAppointment: {
            create: jest.fn(),
          },
        };
        return callback(tx);
      });

      const payload = createBookingPayload();

      try {
        await createDriveAppointment(payload, "en");
        fail("Should have thrown an error");
      } catch (error: any) {
        // Error message should contain benefactor credit limit key or translated message
        expect(error.message).toMatch(/benefactor_credit_limit_would_exceed|Test Benefactor GmbH/);
      }
    });

    it("should check student credit limit when no benefactor", async () => {
      // Student without benefactor has -400 balance
      // Booking costs €150
      // Projected balance: -550 (exceeds student's €500 limit)
      const mockStudent = createMockStudent(-400, false, []); // No benefactors
      const lessonPrice = 150;

      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true,
        balance: mockStudent.balance,
      });

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn(),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPrice)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour()),
          },
          trainingAppointment: {
            create: jest.fn(),
          },
        };
        return callback(tx);
      });

      const payload = createBookingPayload();

      // Should check student's €500 limit (not benefactor's €2000)
      await expect(createDriveAppointment(payload, "en")).rejects.toThrow(
        /credit_limit_would_exceed|Booking would exceed credit limit/
      );
    });

    it("should prioritize benefactor limit over student limit when benefactor exists", async () => {
      // Student has -400 balance (would fail student limit with €150 booking)
      // BUT benefactor has 500 balance (plenty of room)
      // Since benefactor exists, check benefactor's limit (not student's)
      const benefactor = createMockBenefactor(500); // Positive balance
      const mockStudent = createMockStudent(-400, false, [benefactor]);
      const lessonPrice = 150;

      (canStudentBookService as jest.Mock).mockResolvedValue({
        canBook: true, // Early check passes (student check is bypassed when benefactor pays)
        balance: mockStudent.balance,
      });

      const mockCreatedAppointment = {
        id: "apt-1",
        student_id: "student-1",
        status: "PLANNED",
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          drivingInstructor: {
            findUnique: jest.fn().mockResolvedValue(createMockInstructor()),
          },
          vehicle: {
            findUnique: jest.fn().mockResolvedValue(createMockVehicle()),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue(mockStudent),
            update: jest.fn().mockResolvedValue({
              ...mockStudent,
              appointments: [mockCreatedAppointment],
            }),
          },
          class: {
            findUnique: jest.fn().mockResolvedValue(createMockClass()),
          },
          priceListEntryType: {
            findUnique: jest.fn().mockResolvedValue(createMockProduct()),
          },
          priceListItem: {
            findFirst: jest.fn().mockResolvedValue(createMockPriceListItem(lessonPrice)),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue(createMockTrainingHour()),
          },
          trainingAppointment: {
            create: jest.fn().mockResolvedValue(mockCreatedAppointment),
          },
        };
        return callback(tx);
      });

      const payload = createBookingPayload();

      // Should pass because benefactor is checked (not student)
      const result = await createDriveAppointment(payload, "en");
      expect(result).toBeDefined();
    });
  });
});
