import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

/**
 * Helper to create a mock Decimal-like object for tests
 */
function mockDecimal(value: number) {
  return {
    toNumber: () => value,
    toString: () => value.toString(),
    toFixed: (digits?: number) => value.toFixed(digits ?? 2),
    isZero: () => value === 0,
    greaterThan: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return value > otherValue;
    },
    lessThan: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return value < otherValue;
    },
    mul: (other: number) => mockDecimal(value * other),
    div: (other: number) => mockDecimal(value / other),
    minus: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return mockDecimal(value - otherValue);
    },
    plus: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return mockDecimal(value + otherValue);
    },
    negated: () => mockDecimal(-value),
  };
}

// Mock Prisma client
const mockPrisma = {
  trainingAppointment: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  testPlanner: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  drivingInstructor: {
    findUnique: jest.fn(),
  },
  student: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  class: {
    findUnique: jest.fn(),
  },
  vehicle: {
    findUnique: jest.fn(),
    update: jest.fn(),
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
  trainingProgress: {
    findFirst: jest.fn(),
    update: jest.fn(),
  },
  studentPaymentMethod: {
    findMany: jest.fn(),
  },
  account: {
    findFirst: jest.fn(),
  },
  $transaction: jest.fn(async (callbackOrPromises: any) => {
    if (typeof callbackOrPromises === "function") {
      // Execute callback with mock transaction client
      return callbackOrPromises(mockPrisma);
    }
    return Promise.all(callbackOrPromises);
  }),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock training-appointment utils
jest.unstable_mockModule(
  "../../../../src/services/utils/training-appointment/index.js",
  () => ({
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
  })
);

// Mock include-objects module
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/include-objects.js",
  () => ({
    __esModule: true,
    trainingAppointmentInclude: {
      student: true,
      instructor: true,
      vehicle: true,
      class: true,
      product: true,
      test_info: true,
    },
  })
);

// Mock service-translation-helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
      idRequired: (entity: string) => `${entity} ID is required`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
      fieldRequired: (field: string) => `${field} is required`,
      fieldsRequired: (fields: string) => `${fields} are required`,
    },
    custom: (key: string, params?: any) => `Error: ${key}`,
  },
  createServiceMessages: jest.fn().mockReturnValue({
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
      idRequired: (entity: string) => `${entity} ID is required`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
    },
    booking: {
      cannotStartTooEarly: (minutes: number) =>
        `Cannot start lesson more than ${minutes} minutes before scheduled time`,
      cannotStartNotPlanned: (status: string) =>
        `Cannot start lesson with status ${status}`,
      lessonStarted: () => "Lesson started successfully",
      lessonCompleted: () => "Lesson completed successfully",
      studentMarkedNoShow: () => "Student marked as no-show",
      cannotMarkNoShowNotInProgress: (status: string) =>
        `Cannot mark no-show with status ${status}`,
      cannotCompleteNotInProgress: (status: string) =>
        `Cannot complete lesson with status ${status}`,
      cannotCompleteTooEarly: (minutes: number) =>
        `Cannot complete lesson more than ${minutes} minutes before end time`,
      appointmentCancelled: () => "Appointment cancelled",
      appointmentCancelledWithFee: (feePercent: number) =>
        `Appointment cancelled with ${feePercent}% fee`,
      cannotCancelStatus: (status: string) => `Cannot cancel with status ${status}`,
      cannotCancelPastAppointment: () => "Cannot cancel past appointment",
      documentsNotSigned: (docs: string) =>
        `Following documents must be signed: ${docs}`,
    },
    custom: (key: string, params?: any) => `Error: ${key}`,
  }),
}));

// Mock companySettings module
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
    getSchedulingDefaults: jest.fn().mockResolvedValue({
      slotIncrementMinutes: 15,
      lessonDurationMinutes: 45,
      defaultStartTime: "08:00",
      defaultEndTime: "16:30",
      bookingRequestExpiryHours: 24,
      bookingWindowDays: 14,
      minimumNoticeHours: 0,
    }),
  })
);

// Mock appointmentInvoiceService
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

// Mock paymentService
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/paymentService.js",
  () => ({
    __esModule: true,
    canStudentBookService: jest.fn().mockResolvedValue({ canBook: true }),
    DEFAULT_CREDIT_LIMIT: mockDecimal(500),
    DEFAULT_BENEFACTOR_CREDIT_LIMIT: mockDecimal(1000),
  })
);

// Mock instructors service
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/instructors.js",
  () => ({
    __esModule: true,
    getInstructor: jest.fn().mockResolvedValue({
      id: "instructor-1",
      first_name: "Hans",
      last_name: "Müller",
      availability: [],
      training_appointments: [],
      lessons: [],
    }),
  })
);

// Mock document validation helper
jest.unstable_mockModule("../../../../src/utils/document-validation-helper.js", () => ({
  __esModule: true,
  validateStudentDocumentsForActivity: jest.fn().mockResolvedValue(undefined),
}));

// Mock invoiceEmailService
jest.unstable_mockModule("../../../../src/services/email/invoiceEmailService.js", () => ({
  __esModule: true,
  sendInvoiceEmail: jest.fn().mockResolvedValue({ success: true }),
}));

// Mock messages config
jest.unstable_mockModule("../../../../src/config/messages.js", () => ({
  __esModule: true,
  messages: {
    notFound: (entity: string) => `${entity} not found`,
    fullyBooked: "No seats available",
    alreadyBooked: "Already booked",
  },
}));

// Mock translate utility
jest.unstable_mockModule("../../../../src/utils/translate.js", () => ({
  __esModule: true,
  translateError: jest.fn().mockReturnValue("Translated error message"),
}));

// Dynamic imports after mocks
let getAllTrainingAppointments: any;
let checkTrainingAppointmentExist: any;
let validateTrainingAppointmentExist: any;
let deleteTrainingAppointments: any;
let updateTestAppointment: any;
let createTestAppointment: any;
let getBillingTiming: any;
let createAppointmentInvoiceWithTx: any;

beforeAll(async () => {
  const module = await import(
    "../../../../src/services/db/fahrschule/trainingAppointment.js"
  );
  getAllTrainingAppointments = module.getAllTrainingAppointments;
  checkTrainingAppointmentExist = module.checkTrainingAppointmentExist;
  validateTrainingAppointmentExist = module.validateTrainingAppointmentExist;
  deleteTrainingAppointments = module.deleteTrainingAppointments;
  updateTestAppointment = module.updateTestAppointment;
  createTestAppointment = module.createTestAppointment;

  // Import mocks for assertions
  const companySettingsMock = await import(
    "../../../../src/services/db/fahrschule/companySettings.js"
  );
  getBillingTiming = companySettingsMock.getBillingTiming;

  const invoiceServiceMock = await import(
    "../../../../src/services/db/fahrschule/appointmentInvoiceService.js"
  );
  createAppointmentInvoiceWithTx = invoiceServiceMock.createAppointmentInvoiceWithTx;
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("Training Appointment Service - CRUD Operations", () => {
  // ==========================================================================
  // getAllTrainingAppointments Tests
  // ==========================================================================
  describe("getAllTrainingAppointments", () => {
    it("should return all training appointments without deleted ones", async () => {
      const mockAppointments = [
        {
          id: "appt-1",
          type: "NORMAL",
          start: new Date("2025-01-15T10:00:00Z"),
          end: new Date("2025-01-15T10:45:00Z"),
          student_id: "student-1",
          instructor_id: "instructor-1",
          status: "PLANNED",
          student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
          instructor: { id: "instructor-1", first_name: "Hans", last_name: "Müller" },
        },
        {
          id: "appt-2",
          type: "SPECIAL",
          start: new Date("2025-01-15T11:00:00Z"),
          end: new Date("2025-01-15T11:45:00Z"),
          student_id: "student-2",
          instructor_id: "instructor-1",
          status: "PLANNED",
          student: { id: "student-2", first_name: "Anna", last_name: "Schmidt" },
          instructor: { id: "instructor-1", first_name: "Hans", last_name: "Müller" },
        },
      ];

      mockPrisma.trainingAppointment.findMany.mockResolvedValue(mockAppointments);

      const result = await getAllTrainingAppointments();

      expect(result).toHaveLength(2);
      expect(result[0].id).toBe("appt-1");
      expect(result[1].id).toBe("appt-2");
      expect(mockPrisma.trainingAppointment.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.any(Object),
      });
    });

    it("should return empty array when no appointments exist", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);

      const result = await getAllTrainingAppointments();

      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it("should include all related data (student, instructor, vehicle, class)", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);

      await getAllTrainingAppointments();

      expect(mockPrisma.trainingAppointment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.any(Object),
        })
      );
    });

    it("should filter by deleted_at in where clause", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);

      await getAllTrainingAppointments();

      expect(mockPrisma.trainingAppointment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deleted_at: null },
        })
      );
    });
  });

  // ==========================================================================
  // checkTrainingAppointmentExist Tests
  // ==========================================================================
  describe("checkTrainingAppointmentExist", () => {
    it("should return true when appointment exists", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([{ id: "appt-1" }]);

      const result = await checkTrainingAppointmentExist("appt-1");

      expect(result).toBe(true);
      expect(mockPrisma.trainingAppointment.findMany).toHaveBeenCalledWith({
        where: {
          OR: [{ id: "appt-1" }],
        },
      });
    });

    it("should return false when appointment does not exist", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);

      const result = await checkTrainingAppointmentExist("non-existent");

      expect(result).toBe(false);
    });

    it("should return true for existing appointment even if deleted (no filter)", async () => {
      // Note: The current implementation doesn't filter by deleted_at
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([
        { id: "deleted-appt", deleted_at: new Date() },
      ]);

      const result = await checkTrainingAppointmentExist("deleted-appt");

      expect(result).toBe(true);
    });
  });

  // ==========================================================================
  // validateTrainingAppointmentExist Tests
  // ==========================================================================
  describe("validateTrainingAppointmentExist", () => {
    it("should throw error when no ID is provided - null", async () => {
      await expect(validateTrainingAppointmentExist(null as any)).rejects.toThrow();
    });

    it("should throw error when no ID is provided - undefined", async () => {
      await expect(validateTrainingAppointmentExist(undefined as any)).rejects.toThrow();
    });

    it("should throw error when no ID is provided - empty string", async () => {
      await expect(validateTrainingAppointmentExist("" as any)).rejects.toThrow();
    });

    it("should validate single appointment ID successfully", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue({ id: "appt-valid" });

      await expect(validateTrainingAppointmentExist("appt-valid")).resolves.not.toThrow();
    });

    it("should throw NotFoundError for non-existent single ID", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(null);

      await expect(validateTrainingAppointmentExist("missing-id")).rejects.toThrow();
    });

    it("should validate multiple appointment IDs successfully", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([
        { id: "appt-1" },
        { id: "appt-2" },
        { id: "appt-3" },
      ]);

      await expect(
        validateTrainingAppointmentExist(["appt-1", "appt-2", "appt-3"])
      ).resolves.not.toThrow();

      expect(mockPrisma.trainingAppointment.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: ["appt-1", "appt-2", "appt-3"] },
          deleted_at: null,
        },
        select: { id: true },
      });
    });

    it("should throw NotFoundError for partially invalid IDs", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([
        { id: "appt-1" },
        { id: "appt-2" },
      ]);

      await expect(
        validateTrainingAppointmentExist(["appt-1", "appt-2", "invalid-appt"])
      ).rejects.toThrow(/Invalid appointment IDs/);
    });

    it("should handle empty array gracefully", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);

      await expect(validateTrainingAppointmentExist([])).resolves.not.toThrow();
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        trainingAppointment: {
          findUnique: jest.fn().mockResolvedValue({ id: "appt-tx" }),
          findMany: jest.fn().mockResolvedValue([{ id: "appt-tx" }]),
        },
      };

      await expect(
        validateTrainingAppointmentExist("appt-tx", txClient as any)
      ).resolves.not.toThrow();

      expect(txClient.trainingAppointment.findUnique).toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // deleteTrainingAppointments Tests
  // ==========================================================================
  describe("deleteTrainingAppointments", () => {
    it("should soft delete single appointment", async () => {
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findMany: jest.fn().mockResolvedValue([
              { id: "appt-1" },
            ]),
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
        };
        return callback(tx);
      });

      // Mock validation to pass
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([{ id: "appt-1" }]);

      const result = await deleteTrainingAppointments(["appt-1"]);

      expect(result).toBe(true);
    });

    it("should soft delete multiple appointments", async () => {
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findMany: jest.fn().mockResolvedValue([
              { id: "appt-1" },
              { id: "appt-2" },
              { id: "appt-3" },
            ]),
            updateMany: jest.fn().mockResolvedValue({ count: 3 }),
          },
        };
        return callback(tx);
      });

      mockPrisma.trainingAppointment.findMany.mockResolvedValue([
        { id: "appt-1" },
        { id: "appt-2" },
        { id: "appt-3" },
      ]);

      const result = await deleteTrainingAppointments(["appt-1", "appt-2", "appt-3"]);

      expect(result).toBe(true);
    });

    it("should refund customer when appointment has price", async () => {
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findMany: jest.fn().mockResolvedValue([
              { id: "appt-1", price: mockDecimal(100), is_payment_refunded: false },
            ]),
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
        };
        return callback(tx);
      });

      mockPrisma.trainingAppointment.findMany.mockResolvedValue([{ id: "appt-1" }]);

      const result = await deleteTrainingAppointments(["appt-1"]);

      expect(result).toBe(true);
    });

    it("should skip refund when already refunded", async () => {
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findMany: jest.fn().mockResolvedValue([
              { id: "appt-1", price: mockDecimal(100), is_payment_refunded: true },
            ]),
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
        };
        return callback(tx);
      });

      mockPrisma.trainingAppointment.findMany.mockResolvedValue([{ id: "appt-1" }]);

      const result = await deleteTrainingAppointments(["appt-1"]);

      expect(result).toBe(true);
    });

    it("should set deleted_at timestamp when deleting", async () => {
      let capturedUpdateData: any;

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findMany: jest.fn().mockResolvedValue([
              { id: "appt-1", price: null, is_payment_refunded: false },
            ]),
            updateMany: jest.fn().mockImplementation((params) => {
              capturedUpdateData = params.data;
              return { count: 1 };
            }),
          },
        };
        return callback(tx);
      });

      mockPrisma.trainingAppointment.findMany.mockResolvedValue([{ id: "appt-1" }]);

      await deleteTrainingAppointments(["appt-1"]);

      expect(capturedUpdateData.deleted_at).toBeInstanceOf(Date);
    });
  });

  // ==========================================================================
  // updateTestAppointment Tests
  // ==========================================================================
  describe("updateTestAppointment", () => {
    it("should update test appointment successfully", async () => {
      const mockUpdatedAppointment = {
        id: "appt-1",
        type: "THEORY",
        start: new Date("2025-01-16T10:00:00Z"),
        end: new Date("2025-01-16T10:45:00Z"),
        student_id: "student-1",
        instructor_id: "instructor-1",
        status: "PLANNED",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        instructor: { id: "instructor-1", first_name: "Hans", last_name: "Müller" },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue({ id: "appt-1" }),
            update: jest.fn().mockResolvedValue(mockUpdatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await updateTestAppointment("appt-1", {
        start: "2025-01-16T10:00:00Z",
        end: "2025-01-16T10:45:00Z",
      });

      expect(result.id).toBe("appt-1");
    });

    it("should throw NotFoundError when appointment does not exist", async () => {
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(null),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(updateTestAppointment("missing-appt", {})).rejects.toThrow();
    });

    it("should update appointment status", async () => {
      const mockUpdatedAppointment = {
        id: "appt-1",
        status: "COMPLETED",
        student: { id: "student-1" },
        instructor: { id: "instructor-1" },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue({ id: "appt-1" }),
            update: jest.fn().mockResolvedValue(mockUpdatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await updateTestAppointment("appt-1", { status: "COMPLETED" });

      expect(result.status).toBe("COMPLETED");
    });

    it("should update appointment instructor", async () => {
      const mockUpdatedAppointment = {
        id: "appt-1",
        instructor_id: "instructor-2",
        student: { id: "student-1" },
        instructor: { id: "instructor-2", first_name: "Peter", last_name: "Schmidt" },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue({ id: "appt-1" }),
            update: jest.fn().mockResolvedValue(mockUpdatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await updateTestAppointment("appt-1", { instructor: "instructor-2" });

      expect(result.instructor_id).toBe("instructor-2");
    });

    it("should update appointment vehicle", async () => {
      const mockUpdatedAppointment = {
        id: "appt-1",
        vehicle_id: "vehicle-1",
        student: { id: "student-1" },
        instructor: { id: "instructor-1" },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue({ id: "appt-1" }),
            update: jest.fn().mockResolvedValue(mockUpdatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await updateTestAppointment("appt-1", { vehicle: "vehicle-1" });

      expect(result.vehicle_id).toBe("vehicle-1");
    });

    it("should update appointment class", async () => {
      const mockUpdatedAppointment = {
        id: "appt-1",
        class_id: "class-B",
        student: { id: "student-1" },
        instructor: { id: "instructor-1" },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue({ id: "appt-1" }),
            update: jest.fn().mockResolvedValue(mockUpdatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await updateTestAppointment("appt-1", { class: "class-B" });

      expect(result.class_id).toBe("class-B");
    });

    it("should update appointment type", async () => {
      const mockUpdatedAppointment = {
        id: "appt-1",
        type: "PRACTICAL",
        student: { id: "student-1" },
        instructor: { id: "instructor-1" },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue({ id: "appt-1" }),
            update: jest.fn().mockResolvedValue(mockUpdatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await updateTestAppointment("appt-1", { type: "PRACTICAL" });

      expect(result.type).toBe("PRACTICAL");
    });
  });
});

describe("Training Appointment Service - Edge Cases", () => {
  describe("Edge Cases", () => {
    it("should handle multiple appointments for same student", async () => {
      const mockAppointments = [
        { id: "appt-1", student_id: "student-1", type: "NORMAL" },
        { id: "appt-2", student_id: "student-1", type: "SPECIAL" },
        { id: "appt-3", student_id: "student-1", type: "THEORY" },
      ];

      mockPrisma.trainingAppointment.findMany.mockResolvedValue(mockAppointments);

      const result = await getAllTrainingAppointments();

      expect(result).toHaveLength(3);
      expect(result.every((a: any) => a.student_id === "student-1")).toBe(true);
    });

    it("should handle multiple appointments for same instructor", async () => {
      const mockAppointments = [
        { id: "appt-1", instructor_id: "instructor-1", student_id: "student-1" },
        { id: "appt-2", instructor_id: "instructor-1", student_id: "student-2" },
        { id: "appt-3", instructor_id: "instructor-1", student_id: "student-3" },
      ];

      mockPrisma.trainingAppointment.findMany.mockResolvedValue(mockAppointments);

      const result = await getAllTrainingAppointments();

      expect(result).toHaveLength(3);
      expect(result.every((a: any) => a.instructor_id === "instructor-1")).toBe(true);
    });

    it("should handle appointment with null values", async () => {
      const mockAppointments = [
        {
          id: "appt-1",
          type: "THEORY",
          instructor_id: null,
          vehicle_id: null,
          class_id: null,
        },
      ];

      mockPrisma.trainingAppointment.findMany.mockResolvedValue(mockAppointments);

      const result = await getAllTrainingAppointments();

      expect(result[0].instructor_id).toBeNull();
      expect(result[0].vehicle_id).toBeNull();
      expect(result[0].class_id).toBeNull();
    });

    it("should handle special characters in notes field", async () => {
      const mockAppointments = [
        {
          id: "appt-1",
          notes: "Special chars: äöü ß € @ # $ % ^ & * () [] {} | \\ / ? < >",
        },
      ];

      mockPrisma.trainingAppointment.findMany.mockResolvedValue(mockAppointments);

      const result = await getAllTrainingAppointments();

      expect(result[0].notes).toContain("äöü");
      expect(result[0].notes).toContain("€");
    });

    it("should handle very long appointment duration", async () => {
      const mockAppointments = [
        {
          id: "appt-long",
          type: "SPECIAL",
          start: new Date("2025-01-15T08:00:00Z"),
          end: new Date("2025-01-15T17:00:00Z"), // 9 hours
        },
      ];

      mockPrisma.trainingAppointment.findMany.mockResolvedValue(mockAppointments);

      const result = await getAllTrainingAppointments();

      expect(result[0].id).toBe("appt-long");
    });
  });
});

describe("Training Appointment Service - Soft Delete Behavior", () => {
  describe("Soft Delete", () => {
    it("should not permanently delete records", async () => {
      let deleteCalled = false;

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findMany: jest.fn().mockResolvedValue([
              { id: "appt-1", price: null, is_payment_refunded: false },
            ]),
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
            delete: jest.fn().mockImplementation(() => {
              deleteCalled = true;
            }),
          },
        };
        return callback(tx);
      });

      mockPrisma.trainingAppointment.findMany.mockResolvedValue([{ id: "appt-1" }]);

      await deleteTrainingAppointments(["appt-1"]);

      expect(deleteCalled).toBe(false);
    });

    it("should filter out soft-deleted appointments in findMany", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);

      await getAllTrainingAppointments();

      expect(mockPrisma.trainingAppointment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deleted_at: null },
        })
      );
    });
  });
});

describe("createTestAppointment - Invoice Generation", () => {
  const mockTestPlanner = {
    id: "test-planner-1",
    students: [],
    seats_available: 10,
    seats_booked: 0,
    classes: [{ id: "class-1", name: "B" }],
  };

  const mockStudentWithPriceList = {
    id: "student-1",
    tests: [],
    price_list: {
      id: "price-list-1",
      items: [
        {
          id: "item-1",
          main_class_price: 120.0,
          entry_type_id: "exam-theory-type",
          entry_type: {
            id: "exam-theory-type",
            name: "Theoretische Prüfung",
            category: "EXAM",
          },
        },
        {
          id: "item-2",
          main_class_price: 180.0,
          entry_type_id: "exam-practical-type",
          entry_type: {
            id: "exam-practical-type",
            name: "Praktische Prüfung",
            category: "EXAM",
          },
        },
      ],
    },
    benefactors: [],
  };

  const mockAppointment = {
    id: "appt-1",
    type: "THEORY",
    start: new Date("2025-01-20T09:00:00Z"),
    end: new Date("2025-01-20T09:45:00Z"),
    student_id: "student-1",
    test_info_id: "test-planner-1",
    price: mockDecimal(120),
    product_id: "exam-theory-type",
    is_charged: true,
    payer_student_id: "student-1",
    payer_benefactor_id: null,
    student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
  };

  beforeEach(() => {
    // Setup default mocks for transaction
    mockPrisma.$transaction.mockImplementation(async (callback: any) => {
      return callback(mockPrisma);
    });

    mockPrisma.testPlanner.findUnique.mockResolvedValue(mockTestPlanner);
    mockPrisma.student.findUnique.mockResolvedValue(mockStudentWithPriceList);
    mockPrisma.class.findUnique.mockResolvedValue({ id: "class-1", name: "B" });
    mockPrisma.trainingAppointment.create.mockResolvedValue(mockAppointment);
    mockPrisma.testPlanner.update.mockResolvedValue({ ...mockTestPlanner, seats_booked: 1 });
  });

  describe("when billing timing is IMMEDIATE", () => {
    it("should create invoice for theory exam with correct price", async () => {
      const payload = {
        type: "THEORY",
        student: "student-1",
        test_info: "test-planner-1",
        start: "2025-01-20T09:00:00Z",
        email_invoice: true,
        class: "class-1",
      };

      await createTestAppointment(payload, "de");

      // Verify invoice creation was called with correct parameters
      expect(createAppointmentInvoiceWithTx).toHaveBeenCalledWith(
        expect.anything(), // transaction client
        expect.objectContaining({
          appointment_id: "appt-1",
          student_id: "student-1",
          product_id: "exam-theory-type",
          units: 1,
          price_per_unit: 120.0,
          description: "Theoretische Prüfung",
          billing_timing: "IMMEDIATE",
        })
      );
    });

    it("should create invoice for practical exam with correct price", async () => {
      const practicalAppointment = {
        ...mockAppointment,
        type: "PRACTICAL",
        price: mockDecimal(180),
        product_id: "exam-practical-type",
      };
      mockPrisma.trainingAppointment.create.mockResolvedValue(practicalAppointment);

      const payload = {
        type: "PRACTICAL",
        student: "student-1",
        test_info: "test-planner-1",
        start: "2025-01-20T09:00:00Z",
        email_invoice: true,
        class: "class-1",
      };

      await createTestAppointment(payload, "de");

      expect(createAppointmentInvoiceWithTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          price_per_unit: 180.0,
          description: "Praktische Prüfung",
        })
      );
    });

    it("should set is_charged to true when invoice is created", async () => {
      const payload = {
        type: "THEORY",
        student: "student-1",
        test_info: "test-planner-1",
        start: "2025-01-20T09:00:00Z",
        email_invoice: true,
        class: "class-1",
      };

      await createTestAppointment(payload, "de");

      expect(mockPrisma.trainingAppointment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            is_charged: true,
          }),
        })
      );
    });
  });

  describe("when billing timing is ON_COMPLETION", () => {
    beforeEach(() => {
      (getBillingTiming as jest.Mock).mockResolvedValue("ON_COMPLETION");
    });

    it("should NOT create invoice immediately", async () => {
      const payload = {
        type: "THEORY",
        student: "student-1",
        test_info: "test-planner-1",
        start: "2025-01-20T09:00:00Z",
        email_invoice: true,
        class: "class-1",
      };

      mockPrisma.trainingAppointment.create.mockResolvedValue({
        ...mockAppointment,
        is_charged: false,
      });

      await createTestAppointment(payload, "de");

      expect(createAppointmentInvoiceWithTx).not.toHaveBeenCalled();
    });

    it("should set is_charged to false", async () => {
      const payload = {
        type: "THEORY",
        student: "student-1",
        test_info: "test-planner-1",
        start: "2025-01-20T09:00:00Z",
        email_invoice: true,
        class: "class-1",
      };

      await createTestAppointment(payload, "de");

      expect(mockPrisma.trainingAppointment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            is_charged: false,
          }),
        })
      );
    });
  });

  describe("when no exam price is configured", () => {
    beforeEach(() => {
      (getBillingTiming as jest.Mock).mockResolvedValue("IMMEDIATE");
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudentWithPriceList,
        price_list: null, // No price list
      });
    });

    it("should NOT create invoice when no price list exists", async () => {
      const payload = {
        type: "THEORY",
        student: "student-1",
        test_info: "test-planner-1",
        start: "2025-01-20T09:00:00Z",
        email_invoice: true,
        class: "class-1",
      };

      mockPrisma.trainingAppointment.create.mockResolvedValue({
        ...mockAppointment,
        price: mockDecimal(0),
        is_charged: false,
      });

      await createTestAppointment(payload, "de");

      expect(createAppointmentInvoiceWithTx).not.toHaveBeenCalled();
    });
  });

  describe("with benefactor payer", () => {
    beforeEach(() => {
      (getBillingTiming as jest.Mock).mockResolvedValue("IMMEDIATE");
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudentWithPriceList,
        benefactors: [{ id: "benefactor-1" }],
      });
    });

    it("should pass benefactor_id to invoice creation", async () => {
      const payload = {
        type: "THEORY",
        student: "student-1",
        test_info: "test-planner-1",
        start: "2025-01-20T09:00:00Z",
        email_invoice: true,
        class: "class-1",
      };

      mockPrisma.trainingAppointment.create.mockResolvedValue({
        ...mockAppointment,
        payer_student_id: null,
        payer_benefactor_id: "benefactor-1",
      });

      await createTestAppointment(payload, "de");

      expect(createAppointmentInvoiceWithTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          benefactor_id: "benefactor-1",
        })
      );
    });

    it("should set payer_benefactor_id on appointment", async () => {
      const payload = {
        type: "THEORY",
        student: "student-1",
        test_info: "test-planner-1",
        start: "2025-01-20T09:00:00Z",
        email_invoice: true,
        class: "class-1",
      };

      await createTestAppointment(payload, "de");

      expect(mockPrisma.trainingAppointment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            payer_benefactor_id: "benefactor-1",
            payer_student_id: null,
          }),
        })
      );
    });
  });
});
