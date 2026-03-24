import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// ============================================================================
// MOCK DEFINITIONS - Must be before any imports that use them
// ============================================================================

// Mock Prisma client
const mockPrisma = {
  trainingAppointment: {
    findMany: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    updateMany: jest.fn() as jest.Mock<any>,
  },
  testPlanner: {
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  drivingInstructor: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  student: {
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  class: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  vehicle: {
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  priceListEntryType: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  priceListItem: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  trainingHours: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  trainingProgress: {
    findFirst: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  studentPaymentMethod: {
    findMany: jest.fn() as jest.Mock<any>,
  },
  stripePaymentIntent: {
    findFirst: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  $transaction: jest.fn() as jest.Mock<any>,
};

// Register mocks BEFORE any dynamic imports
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
  refundToOriginalPayer: jest
    .fn()
    .mockResolvedValue({ needsGutschrift: false, refundAmount: new Decimal(0) }),
  createAppointmentCreditNote: jest.fn().mockResolvedValue(undefined),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/include-objects.js", () => ({
  __esModule: true,
  trainingAppointmentInclude: { student: true, instructor: true, vehicle: true, class: true },
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  canStudentBookService: jest.fn().mockResolvedValue({ canBook: true, reason: null }),
  DEFAULT_CREDIT_LIMIT: new Decimal(500),
  DEFAULT_BENEFACTOR_CREDIT_LIMIT: new Decimal(1000),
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

jest.unstable_mockModule("../../../../../src/controllers/fahrschule/appointmentController.js", () => ({
  __esModule: true,
}));

// ============================================================================
// IMPORT MODULES AFTER MOCKS ARE REGISTERED
// ============================================================================

const { BadRequestError, NotFoundError, ConflictError } = await import(
  "../../../../../src/middleware/appError.js"
);

const {
  getAllTrainingAppointments,
  checkTrainingAppointmentExist,
  validateTrainingAppointmentExist,
  createTestAppointment,
  updateTestAppointment,
  deleteTrainingAppointments,
  createDriveAppointment,
  startLesson,
  completeLesson,
  markNoShow,
  cancelAppointment,
  START_LESSON_WINDOW_MINUTES,
  COMPLETE_LESSON_WINDOW_MINUTES,
} = await import("../../../../../src/services/db/fahrschule/trainingAppointment.js");

// ============================================================================
// TEST SUITE
// ============================================================================

describe("Training Appointment Service Tests", () => {
  const mockInstructor = {
    id: "instructor-1",
    first_name: "Peter",
    last_name: "Schmidt",
    availability: [{ day: "Monday", is_available: true }],
    training_appointments: [],
    lessons: [],
    branch: { no_show_fee_percent: 100 },
    user: { id: "user-instructor-1" },
  };

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    balance: new Decimal(100),
    benefactors: [],
    tests: [],
    price_list: { items: [] },
    documents: [],
    user: { id: "user-student-1" },
  };

  const mockClass = { id: "class-1", name: "Class B", deleted_at: null };
  const mockVehicle = { id: "vehicle-1", brand: "VW", model: "Golf", deleted_at: null };
  const mockProduct = { id: "product-1", name: "Normal Fahrstunde", category: "DRIVING", deleted_at: null };
  const mockPriceListItem = { id: "price-item-1", class_id: "class-1", entry_type_id: "product-1", main_class_price: 50 };
  const mockTrainingHour = { id: "training-hour-1", class_id: "class-1", product_id: "product-1", mins_per_hour: 45 };

  const mockAppointment = {
    id: "appointment-1",
    student_id: "student-1",
    instructor_id: "instructor-1",
    class_id: "class-1",
    vehicle_id: "vehicle-1",
    product_id: "product-1",
    type: "NORMAL",
    start: new Date("2030-06-15T10:00:00"),
    end: new Date("2030-06-15T10:45:00"),
    status: "PLANNED",
    price: new Decimal(50),
    is_charged: false,
    is_payment_refunded: false,
    progress_counted: false,
    deleted_at: null,
    student: mockStudent,
    instructor: mockInstructor,
  };

  const mockTestPlanner = {
    id: "test-planner-1",
    students: [],
    seats_available: 10,
    seats_booked: 0,
    classes: [mockClass],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (callback: any) => {
      if (typeof callback === "function") {
        return callback({
          trainingAppointment: mockPrisma.trainingAppointment,
          testPlanner: mockPrisma.testPlanner,
          drivingInstructor: mockPrisma.drivingInstructor,
          student: mockPrisma.student,
          class: mockPrisma.class,
          vehicle: mockPrisma.vehicle,
          priceListEntryType: mockPrisma.priceListEntryType,
          priceListItem: mockPrisma.priceListItem,
          trainingHours: mockPrisma.trainingHours,
          trainingProgress: mockPrisma.trainingProgress,
          stripePaymentIntent: mockPrisma.stripePaymentIntent,
        });
      }
      return Promise.all(callback);
    });
  });

  describe("getAllTrainingAppointments", () => {
    it("should return all training appointments", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([mockAppointment]);

      const result = await getAllTrainingAppointments();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("appointment-1");
    });

    it("should return empty array when no appointments exist", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);

      const result = await getAllTrainingAppointments();

      expect(result).toHaveLength(0);
    });
  });

  describe("checkTrainingAppointmentExist", () => {
    it("should return true when appointment exists", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([mockAppointment]);

      const result = await checkTrainingAppointmentExist("appointment-1");

      expect(result).toBe(true);
    });

    it("should return false when appointment does not exist", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);

      const result = await checkTrainingAppointmentExist("nonexistent");

      expect(result).toBe(false);
    });
  });

  describe("validateTrainingAppointmentExist", () => {
    it("should throw BadRequestError when no ID provided", async () => {
      await expect(validateTrainingAppointmentExist(null as any)).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError for single invalid ID", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(null);

      await expect(validateTrainingAppointmentExist("invalid-id")).rejects.toThrow(NotFoundError);
    });

    it("should throw NotFoundError when some IDs in array are invalid", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([{ id: "appointment-1" }]);

      await expect(
        validateTrainingAppointmentExist(["appointment-1", "invalid-id"])
      ).rejects.toThrow(NotFoundError);
    });

    it("should not throw when all IDs are valid", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([
        { id: "appointment-1" },
        { id: "appointment-2" },
      ]);

      await expect(
        validateTrainingAppointmentExist(["appointment-1", "appointment-2"])
      ).resolves.toBeUndefined();
    });

    it("should validate single ID successfully when it exists", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(mockAppointment);

      await expect(validateTrainingAppointmentExist("appointment-1")).resolves.toBeUndefined();
    });
  });

  describe("createTestAppointment", () => {
    beforeEach(() => {
      mockPrisma.testPlanner.findUnique.mockResolvedValue(mockTestPlanner);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.class.findUnique.mockResolvedValue(mockClass);
      mockPrisma.trainingAppointment.create.mockResolvedValue(mockAppointment);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlanner);
    });

    it("should create a test appointment", async () => {
      const result = await createTestAppointment({
        type: "THEORY" as any,
        test_info: "test-planner-1",
        student: "student-1",
        start: "2030-06-15T10:00:00",
        email_invoice: false,
      });

      expect(mockPrisma.trainingAppointment.create).toHaveBeenCalled();
      expect(mockPrisma.testPlanner.update).toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    it("should throw NotFoundError when test plan not found", async () => {
      mockPrisma.testPlanner.findUnique.mockResolvedValue(null);

      await expect(
        createTestAppointment({
          type: "THEORY" as any,
          test_info: "invalid",
          student: "student-1",
          start: "2030-06-15T10:00:00",
          email_invoice: false,
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw NotFoundError when student not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(
        createTestAppointment({
          type: "THEORY" as any,
          test_info: "test-planner-1",
          student: "invalid",
          start: "2030-06-15T10:00:00",
          email_invoice: false,
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw ConflictError when test is fully booked", async () => {
      mockPrisma.testPlanner.findUnique.mockResolvedValue({
        ...mockTestPlanner,
        seats_available: 5,
        seats_booked: 5,
      });

      await expect(
        createTestAppointment({
          type: "THEORY" as any,
          test_info: "test-planner-1",
          student: "student-1",
          start: "2030-06-15T10:00:00",
          email_invoice: false,
        })
      ).rejects.toThrow(ConflictError);
    });

    it("should throw ConflictError when student already booked", async () => {
      mockPrisma.testPlanner.findUnique.mockResolvedValue({
        ...mockTestPlanner,
        students: [{ id: "student-1" }],
      });

      await expect(
        createTestAppointment({
          type: "THEORY" as any,
          test_info: "test-planner-1",
          student: "student-1",
          start: "2030-06-15T10:00:00",
          email_invoice: false,
        })
      ).rejects.toThrow(ConflictError);
    });
  });

  describe("updateTestAppointment", () => {
    it("should update a test appointment", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(mockAppointment);
      mockPrisma.trainingAppointment.update.mockResolvedValue({
        ...mockAppointment,
        status: "IN_PROGRESS",
      });

      const result = await updateTestAppointment("appointment-1", { status: "IN_PROGRESS" });

      expect(result.status).toBe("IN_PROGRESS");
    });

    it("should throw NotFoundError when appointment not found", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(null);

      await expect(updateTestAppointment("invalid", { status: "COMPLETED" })).rejects.toThrow(
        NotFoundError
      );
    });
  });

  describe("deleteTrainingAppointments", () => {
    it("should soft delete appointments", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([
        { ...mockAppointment, price: new Decimal(50), is_payment_refunded: false },
      ]);
      mockPrisma.trainingAppointment.updateMany.mockResolvedValue({ count: 1 });

      const result = await deleteTrainingAppointments(["appointment-1"]);

      expect(mockPrisma.trainingAppointment.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["appointment-1"] } },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result).toBe(true);
    });
  });

  describe("createDriveAppointment", () => {
    beforeEach(() => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        ...mockInstructor,
        training_appointments: [],
        lessons: [],
      });
      mockPrisma.vehicle.findUnique.mockResolvedValue(mockVehicle);
      mockPrisma.student.findUnique.mockResolvedValue({ ...mockStudent, appointments: [] });
      mockPrisma.class.findUnique.mockResolvedValue(mockClass);
      mockPrisma.priceListEntryType.findUnique.mockResolvedValue(mockProduct);
      mockPrisma.priceListItem.findFirst.mockResolvedValue(mockPriceListItem);
      mockPrisma.trainingHours.findFirst.mockResolvedValue(mockTrainingHour);
      mockPrisma.student.update.mockResolvedValue({ appointments: [mockAppointment] });
    });

    it("should create a drive appointment", async () => {
      const result = await createDriveAppointment({
        student: "student-1",
        instructor: "instructor-1",
        vehicle: "vehicle-1",
        class: "class-1",
        product_id: "product-1",
        start: "2030-06-15T10:00:00",
        end: "2030-06-15T10:45:00",
        units: 1,
      });

      expect(mockPrisma.student.update).toHaveBeenCalled();
      expect(result.data).toBeDefined();
      expect(result.isOverlapping).toBe(false);
    });

    it("should throw NotFoundError when instructor not found", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(null);

      await expect(
        createDriveAppointment({
          student: "student-1",
          instructor: "invalid",
          vehicle: "vehicle-1",
          class: "class-1",
          product_id: "product-1",
          start: "2030-06-15T10:00:00",
          end: "2030-06-15T10:45:00",
          units: 1,
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw NotFoundError when vehicle not found", async () => {
      mockPrisma.vehicle.findUnique.mockResolvedValue(null);

      await expect(
        createDriveAppointment({
          student: "student-1",
          instructor: "instructor-1",
          vehicle: "invalid",
          class: "class-1",
          product_id: "product-1",
          start: "2030-06-15T10:00:00",
          end: "2030-06-15T10:45:00",
          units: 1,
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw NotFoundError when student not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(
        createDriveAppointment({
          student: "invalid",
          instructor: "instructor-1",
          vehicle: "vehicle-1",
          class: "class-1",
          product_id: "product-1",
          start: "2030-06-15T10:00:00",
          end: "2030-06-15T10:45:00",
          units: 1,
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw NotFoundError when class not found", async () => {
      mockPrisma.class.findUnique.mockResolvedValue(null);

      await expect(
        createDriveAppointment({
          student: "student-1",
          instructor: "instructor-1",
          vehicle: "vehicle-1",
          class: "invalid",
          product_id: "product-1",
          start: "2030-06-15T10:00:00",
          end: "2030-06-15T10:45:00",
          units: 1,
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw NotFoundError when product not found", async () => {
      mockPrisma.priceListEntryType.findUnique.mockResolvedValue(null);

      await expect(
        createDriveAppointment({
          student: "student-1",
          instructor: "instructor-1",
          vehicle: "vehicle-1",
          class: "class-1",
          product_id: "invalid",
          start: "2030-06-15T10:00:00",
          end: "2030-06-15T10:45:00",
          units: 1,
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw BadRequestError when price list item not found", async () => {
      mockPrisma.priceListItem.findFirst.mockResolvedValue(null);

      await expect(
        createDriveAppointment({
          student: "student-1",
          instructor: "instructor-1",
          vehicle: "vehicle-1",
          class: "class-1",
          product_id: "product-1",
          start: "2030-06-15T10:00:00",
          end: "2030-06-15T10:45:00",
          units: 1,
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError when training hours not configured", async () => {
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);

      await expect(
        createDriveAppointment({
          student: "student-1",
          instructor: "instructor-1",
          vehicle: "vehicle-1",
          class: "class-1",
          product_id: "product-1",
          start: "2030-06-15T10:00:00",
          end: "2030-06-15T10:45:00",
          units: 1,
        })
      ).rejects.toThrow(BadRequestError);
    });
  });

  describe("startLesson", () => {
    it("should start a lesson successfully", async () => {
      const futureStart = new Date();
      futureStart.setMinutes(futureStart.getMinutes() + 5);

      mockPrisma.trainingAppointment.findUnique.mockResolvedValue({
        ...mockAppointment,
        start: futureStart,
        status: "PLANNED",
        instructor_id: "instructor-1",
        student: { ...mockStudent, documents: [] },
      });
      mockPrisma.trainingAppointment.update.mockResolvedValue({
        ...mockAppointment,
        status: "IN_PROGRESS",
        started_at: new Date(),
      });

      const result = await startLesson("appointment-1", "instructor-1");

      expect(result.success).toBe(true);
      expect(result.appointment?.status).toBe("IN_PROGRESS");
    });

    it("should throw NotFoundError when appointment not found", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(null);

      await expect(startLesson("invalid", "instructor-1")).rejects.toThrow(NotFoundError);
    });

    it("should throw BadRequestError when instructor does not own appointment", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue({
        ...mockAppointment,
        instructor_id: "other-instructor",
      });

      await expect(startLesson("appointment-1", "instructor-1")).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError when status is not PLANNED", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue({
        ...mockAppointment,
        status: "COMPLETED",
        instructor_id: "instructor-1",
      });

      await expect(startLesson("appointment-1", "instructor-1")).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError when trying to start too early", async () => {
      const farFuture = new Date();
      farFuture.setHours(farFuture.getHours() + 2);

      mockPrisma.trainingAppointment.findUnique.mockResolvedValue({
        ...mockAppointment,
        start: farFuture,
        status: "PLANNED",
        instructor_id: "instructor-1",
        student: { ...mockStudent, documents: [] },
      });

      await expect(startLesson("appointment-1", "instructor-1")).rejects.toThrow(BadRequestError);
    });
  });

  describe("completeLesson", () => {
    it("should complete a lesson successfully", async () => {
      const endTime = new Date();
      endTime.setMinutes(endTime.getMinutes() + 5);

      mockPrisma.trainingAppointment.findUnique.mockResolvedValue({
        ...mockAppointment,
        end: endTime,
        status: "IN_PROGRESS",
        instructor_id: "instructor-1",
        student: { ...mockStudent, benefactors: [] },
      });
      mockPrisma.trainingAppointment.update.mockResolvedValue({
        ...mockAppointment,
        status: "COMPLETED",
        completed_at: new Date(),
      });
      mockPrisma.trainingProgress.findFirst.mockResolvedValue(null);

      const result = await completeLesson("appointment-1", "instructor-1", "Great lesson");

      expect(result.success).toBe(true);
      expect(result.appointment?.status).toBe("COMPLETED");
    });

    it("should throw NotFoundError when appointment not found", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(null);

      await expect(completeLesson("invalid", "instructor-1")).rejects.toThrow(NotFoundError);
    });

    it("should throw BadRequestError when status is not IN_PROGRESS", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue({
        ...mockAppointment,
        status: "PLANNED",
        instructor_id: "instructor-1",
      });

      await expect(completeLesson("appointment-1", "instructor-1")).rejects.toThrow(BadRequestError);
    });
  });

  describe("markNoShow", () => {
    it("should mark student as no-show", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue({
        ...mockAppointment,
        status: "IN_PROGRESS",
        instructor_id: "instructor-1",
        instructor: mockInstructor,
        student: mockStudent,
      });
      mockPrisma.trainingAppointment.update.mockResolvedValue({
        ...mockAppointment,
        status: "NO_SHOW",
        completed_at: new Date(),
      });

      const result = await markNoShow("appointment-1", "instructor-1", "Student did not show up");

      expect(result.success).toBe(true);
      expect(result.appointment?.status).toBe("NO_SHOW");
    });

    it("should throw NotFoundError when appointment not found", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(null);

      await expect(markNoShow("invalid", "instructor-1")).rejects.toThrow(NotFoundError);
    });

    it("should throw BadRequestError when status is not IN_PROGRESS", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue({
        ...mockAppointment,
        status: "PLANNED",
        instructor_id: "instructor-1",
      });

      await expect(markNoShow("appointment-1", "instructor-1")).rejects.toThrow(BadRequestError);
    });
  });

  describe("cancelAppointment", () => {
    it("should cancel appointment by instructor", async () => {
      const futureStart = new Date();
      futureStart.setDate(futureStart.getDate() + 7);

      mockPrisma.trainingAppointment.findUnique.mockResolvedValue({
        ...mockAppointment,
        start: futureStart,
        status: "PLANNED",
        instructor: { ...mockInstructor, user: { id: "user-instructor-1" } },
        student: mockStudent,
      });
      mockPrisma.trainingAppointment.update.mockResolvedValue({
        ...mockAppointment,
        status: "CANCELLED",
        cancelled_at: new Date(),
        cancelled_by: "INSTRUCTOR",
      });

      const result = await cancelAppointment(
        "appointment-1",
        "user-instructor-1",
        "INSTRUCTOR",
        "Schedule conflict"
      );

      expect(result.success).toBe(true);
      expect(result.appointment?.status).toBe("CANCELLED");
    });

    it("should cancel appointment by student", async () => {
      const futureStart = new Date();
      futureStart.setDate(futureStart.getDate() + 7);

      mockPrisma.trainingAppointment.findUnique.mockResolvedValue({
        ...mockAppointment,
        start: futureStart,
        status: "PLANNED",
        instructor: mockInstructor,
        student: { ...mockStudent, user: { id: "user-student-1" } },
      });
      mockPrisma.trainingAppointment.update.mockResolvedValue({
        ...mockAppointment,
        status: "CANCELLED",
        cancelled_at: new Date(),
        cancelled_by: "STUDENT",
      });

      const result = await cancelAppointment(
        "appointment-1",
        "user-student-1",
        "STUDENT",
        "Cannot attend"
      );

      expect(result.success).toBe(true);
    });

    it("should throw NotFoundError when appointment not found", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(null);

      await expect(cancelAppointment("invalid", "user-1", "INSTRUCTOR", "reason")).rejects.toThrow(
        NotFoundError
      );
    });

    it("should throw BadRequestError when status does not allow cancellation", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue({
        ...mockAppointment,
        status: "COMPLETED",
        instructor: { ...mockInstructor, user: { id: "user-instructor-1" } },
      });

      await expect(
        cancelAppointment("appointment-1", "user-instructor-1", "INSTRUCTOR", "reason")
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError when trying to cancel past appointment", async () => {
      const pastStart = new Date();
      pastStart.setDate(pastStart.getDate() - 1);

      mockPrisma.trainingAppointment.findUnique.mockResolvedValue({
        ...mockAppointment,
        start: pastStart,
        status: "PLANNED",
        instructor: { ...mockInstructor, user: { id: "user-instructor-1" } },
      });

      await expect(
        cancelAppointment("appointment-1", "user-instructor-1", "INSTRUCTOR", "reason")
      ).rejects.toThrow(BadRequestError);
    });
  });

  describe("Constants", () => {
    it("should export START_LESSON_WINDOW_MINUTES as 15", () => {
      expect(START_LESSON_WINDOW_MINUTES).toBe(15);
    });

    it("should export COMPLETE_LESSON_WINDOW_MINUTES as 15", () => {
      expect(COMPLETE_LESSON_WINDOW_MINUTES).toBe(15);
    });
  });
});
