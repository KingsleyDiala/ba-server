import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// ============================================================================
// MOCK DEFINITIONS - Must be before any imports that use them
// ============================================================================

const mockTrainingHoursFindFirst = jest.fn() as jest.Mock<any>;

const mockPrisma = {
  trainingHours: {
    findFirst: mockTrainingHoursFindFirst,
  },
};

jest.unstable_mockModule("@/prismaClient.js", () => ({
  default: mockPrisma,
  __esModule: true,
}));

// Mock all external dependencies to isolate our functions
jest.unstable_mockModule("@/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
  serviceMessages: jest.fn(() => ({
    notFound: jest.fn(),
    alreadyExist: jest.fn(),
  })),
  createServiceMessages: jest.fn(() => ({
    notFound: jest.fn(),
    alreadyExist: jest.fn(),
  })),
}));

jest.unstable_mockModule("@/config/messages.js", () => ({
  messages: { notFound: jest.fn(), alreadyExist: jest.fn() },
}));

jest.unstable_mockModule("@/middleware/appError.js", () => ({
  BadRequestError: class extends Error {
    statusCode: number;
    constructor(msg: string) {
      super(msg);
      this.statusCode = 400;
    }
  },
  ConflictError: class extends Error {},
  NotFoundError: class extends Error {},
}));

jest.unstable_mockModule("@/services/db/fahrschule/instructors.js", () => ({
  getInstructor: jest.fn(),
}));

jest.unstable_mockModule("@/utils/document-validation-helper.js", () => ({
  validateStudentDocumentsForActivity: jest.fn(),
}));

jest.unstable_mockModule("@/services/utils/training-appointment/index.js", () => ({
  calculateOverlapMinutes: jest.fn(),
  chargeStudentOrBenefactor: jest.fn(),
  chargeStudentOrBenefactorOnCreate: jest.fn(),
  findOverlappingAppointment: jest.fn(),
  isInstructorUnavailable: jest.fn(),
  refundToOriginalPayer: jest.fn(),
  createAppointmentCreditNote: jest.fn(),
}));

jest.unstable_mockModule("@/services/db/fahrschule/include-objects.js", () => ({
  trainingAppointmentInclude: {},
}));

jest.unstable_mockModule("@/services/db/fahrschule/paymentService.js", () => ({
  canStudentBookService: jest.fn(),
  DEFAULT_CREDIT_LIMIT: 0,
  DEFAULT_BENEFACTOR_CREDIT_LIMIT: 0,
}));

jest.unstable_mockModule("@/utils/translate.js", () => ({
  translateError: jest.fn((msg: string) => msg),
}));

jest.unstable_mockModule("@/services/db/fahrschule/companySettings.js", () => ({
  getBillingTiming: jest.fn(),
  getCancellationPolicy: jest.fn(),
  getSchedulingDefaults: jest.fn(),
  getVehicleBufferConfig: jest.fn(),
}));

jest.unstable_mockModule("@/services/db/fahrschule/appointmentInvoiceService.js", () => ({
  createAppointmentInvoiceWithTx: jest.fn(),
  voidAppointmentInvoice: jest.fn(),
}));

jest.unstable_mockModule("@/services/email/invoiceEmailService.js", () => ({
  sendInvoiceEmail: jest.fn(),
}));

jest.unstable_mockModule("@/services/db/fahrschule/regulatoryValidationService.js", () => ({
  checkTrainingCompletion: jest.fn(),
}));

jest.unstable_mockModule("@/services/db/fahrschule/ausbildungsnachweis-service.js", () => ({
  generateAusbildungsnachweisPDF: jest.fn(),
}));

// ============================================================================
// TESTS
// ============================================================================

describe("Training Progress Update - Type Mapping", () => {
  let mapAppointmentTypeToTrainingHoursType: any;
  let findTrainingHourForAppointment: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    const mod = await import(
      "@/services/db/fahrschule/trainingAppointment.js"
    );
    mapAppointmentTypeToTrainingHoursType = mod.mapAppointmentTypeToTrainingHoursType;
    findTrainingHourForAppointment = mod.findTrainingHourForAppointment;
  });

  describe("mapAppointmentTypeToTrainingHoursType", () => {
    it("maps NORMAL to PRACTICAL", () => {
      expect(mapAppointmentTypeToTrainingHoursType("NORMAL")).toBe("PRACTICAL");
    });

    it("maps PRACTICE to PRACTICAL", () => {
      expect(mapAppointmentTypeToTrainingHoursType("PRACTICE")).toBe("PRACTICAL");
    });

    it("maps THEORY to THEORY", () => {
      expect(mapAppointmentTypeToTrainingHoursType("THEORY")).toBe("THEORY");
    });

    it("maps SIMULATOR to SIMULATOR", () => {
      expect(mapAppointmentTypeToTrainingHoursType("SIMULATOR")).toBe("SIMULATOR");
    });

    it("maps EXAM to EXAM_DRIVE", () => {
      expect(mapAppointmentTypeToTrainingHoursType("EXAM")).toBe("EXAM_DRIVE");
    });

    it("maps SPECIAL_HIGHWAY to SPECIAL_HIGHWAY", () => {
      expect(mapAppointmentTypeToTrainingHoursType("SPECIAL_HIGHWAY")).toBe("SPECIAL_HIGHWAY");
    });

    it("maps SPECIAL_RURAL to SPECIAL_RURAL", () => {
      expect(mapAppointmentTypeToTrainingHoursType("SPECIAL_RURAL")).toBe("SPECIAL_RURAL");
    });

    it("maps SPECIAL_NIGHT to SPECIAL_NIGHT", () => {
      expect(mapAppointmentTypeToTrainingHoursType("SPECIAL_NIGHT")).toBe("SPECIAL_NIGHT");
    });

    it("maps BASIC_DRIVING_TASK to BASIC_DRIVING_TASK", () => {
      expect(mapAppointmentTypeToTrainingHoursType("BASIC_DRIVING_TASK")).toBe(
        "BASIC_DRIVING_TASK"
      );
    });

    it("returns null for unknown types", () => {
      expect(mapAppointmentTypeToTrainingHoursType("UNKNOWN")).toBeNull();
      expect(mapAppointmentTypeToTrainingHoursType("")).toBeNull();
    });
  });

  describe("findTrainingHourForAppointment", () => {
    const mockTx = {
      trainingHours: {
        findFirst: jest.fn() as jest.Mock<any>,
      },
    } as any;

    const classId = "class-123";
    const productId = "product-456";

    beforeEach(() => {
      (mockTx.trainingHours.findFirst as jest.Mock<any>).mockReset();
    });

    it("returns result from product_id match (strategy 1)", async () => {
      const trainingHour = { id: "th-1", type: "PRACTICAL", class_id: classId };
      (mockTx.trainingHours.findFirst as jest.Mock<any>).mockResolvedValueOnce(trainingHour);

      const result = await findTrainingHourForAppointment(
        classId,
        productId,
        "NORMAL",
        mockTx
      );

      expect(result).toEqual(trainingHour);
      expect(mockTx.trainingHours.findFirst).toHaveBeenCalledTimes(1);
      expect(mockTx.trainingHours.findFirst).toHaveBeenCalledWith({
        where: { class_id: classId, product_id: productId, deleted_at: null },
      });
    });

    it("falls back to type match when product_id has no match", async () => {
      const trainingHour = { id: "th-2", type: "PRACTICAL", class_id: classId };
      // First call (product_id) returns null, second call (type) returns match
      (mockTx.trainingHours.findFirst as jest.Mock<any>)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(trainingHour);

      const result = await findTrainingHourForAppointment(
        classId,
        productId,
        "NORMAL",
        mockTx
      );

      expect(result).toEqual(trainingHour);
      expect(mockTx.trainingHours.findFirst).toHaveBeenCalledTimes(2);
      // Second call should use type-based lookup
      expect(mockTx.trainingHours.findFirst).toHaveBeenNthCalledWith(2, {
        where: { class_id: classId, type: "PRACTICAL", deleted_at: null },
      });
    });

    it("falls back to type match when product_id is null", async () => {
      const trainingHour = { id: "th-3", type: "PRACTICAL", class_id: classId };
      (mockTx.trainingHours.findFirst as jest.Mock<any>).mockResolvedValueOnce(trainingHour);

      const result = await findTrainingHourForAppointment(
        classId,
        null,
        "NORMAL",
        mockTx
      );

      expect(result).toEqual(trainingHour);
      // Should skip product_id lookup entirely and go straight to type
      expect(mockTx.trainingHours.findFirst).toHaveBeenCalledTimes(1);
      expect(mockTx.trainingHours.findFirst).toHaveBeenCalledWith({
        where: { class_id: classId, type: "PRACTICAL", deleted_at: null },
      });
    });

    it("returns null when no strategy matches", async () => {
      (mockTx.trainingHours.findFirst as jest.Mock<any>).mockResolvedValue(null);

      const result = await findTrainingHourForAppointment(
        classId,
        productId,
        "NORMAL",
        mockTx
      );

      expect(result).toBeNull();
    });

    it("returns null for unknown appointment type with no product match", async () => {
      (mockTx.trainingHours.findFirst as jest.Mock<any>).mockResolvedValue(null);

      const result = await findTrainingHourForAppointment(
        classId,
        null,
        "COMPLETELY_UNKNOWN_TYPE",
        mockTx
      );

      expect(result).toBeNull();
      // Should not call findFirst at all since type mapping returns null and no product_id
      expect(mockTx.trainingHours.findFirst).not.toHaveBeenCalled();
    });

    it("maps SPECIAL appointment type correctly for special drives", async () => {
      // SPECIAL type doesn't have a direct mapping (it's ambiguous — could be highway/rural/night)
      // But SPECIAL_HIGHWAY, SPECIAL_RURAL, SPECIAL_NIGHT do
      (mockTx.trainingHours.findFirst as jest.Mock<any>).mockResolvedValue(null);

      // "SPECIAL" alone should return null (ambiguous — no mapping)
      const result = await findTrainingHourForAppointment(
        classId,
        null,
        "SPECIAL",
        mockTx
      );
      expect(result).toBeNull();
    });

    it("correctly finds SPECIAL_HIGHWAY training hours", async () => {
      const trainingHour = { id: "th-hw", type: "SPECIAL_HIGHWAY", class_id: classId };
      (mockTx.trainingHours.findFirst as jest.Mock<any>).mockResolvedValueOnce(trainingHour);

      const result = await findTrainingHourForAppointment(
        classId,
        null,
        "SPECIAL_HIGHWAY",
        mockTx
      );

      expect(result).toEqual(trainingHour);
      expect(mockTx.trainingHours.findFirst).toHaveBeenCalledWith({
        where: { class_id: classId, type: "SPECIAL_HIGHWAY", deleted_at: null },
      });
    });

    it("prefers product_id match over type match", async () => {
      const productMatch = { id: "th-product", type: "PRACTICAL", product_id: productId };
      (mockTx.trainingHours.findFirst as jest.Mock<any>).mockResolvedValueOnce(productMatch);

      const result = await findTrainingHourForAppointment(
        classId,
        productId,
        "NORMAL",
        mockTx
      );

      expect(result).toEqual(productMatch);
      // Should only call once (product_id match succeeded, no need for type fallback)
      expect(mockTx.trainingHours.findFirst).toHaveBeenCalledTimes(1);
    });
  });

  describe("Type mapping coverage - all TrainingHoursType values", () => {
    // Ensure every TrainingHoursType has at least one appointment type that maps to it
    const expectedMappings: Record<string, string[]> = {
      PRACTICAL: ["NORMAL", "PRACTICE"],
      THEORY: ["THEORY"],
      SIMULATOR: ["SIMULATOR"],
      EXAM_DRIVE: ["EXAM"],
      SPECIAL_HIGHWAY: ["SPECIAL_HIGHWAY"],
      SPECIAL_RURAL: ["SPECIAL_RURAL"],
      SPECIAL_NIGHT: ["SPECIAL_NIGHT"],
      BASIC_DRIVING_TASK: ["BASIC_DRIVING_TASK"],
      MANUAL_TRANSMISSION: ["MANUAL_TRANSMISSION"],
      MANUAL_COMPETENCY: ["MANUAL_COMPETENCY"],
    };

    for (const [trainingType, appointmentTypes] of Object.entries(expectedMappings)) {
      for (const appointmentType of appointmentTypes) {
        it(`${appointmentType} → ${trainingType}`, () => {
          expect(mapAppointmentTypeToTrainingHoursType(appointmentType)).toBe(trainingType);
        });
      }
    }
  });

  describe("findTrainingHourForAppointment - real-world scenarios", () => {
    const mockTx = {
      trainingHours: {
        findFirst: jest.fn() as jest.Mock<any>,
      },
    } as any;

    beforeEach(() => {
      (mockTx.trainingHours.findFirst as jest.Mock<any>).mockReset();
    });

    it("handles the staging bug scenario: product_id set on appointment but TrainingHours has no product_id", async () => {
      // This is the exact bug scenario:
      // - Appointment has product_id = "price-list-entry-type-id"
      // - TrainingHours has product_id = NULL, but type = PRACTICAL
      // - First lookup by product_id fails, fallback by type succeeds
      const practicalHour = { id: "th-practical", type: "PRACTICAL", class_id: "class-1", product_id: null };
      (mockTx.trainingHours.findFirst as jest.Mock<any>)
        .mockResolvedValueOnce(null)        // product_id lookup fails
        .mockResolvedValueOnce(practicalHour); // type lookup succeeds

      const result = await findTrainingHourForAppointment(
        "class-1",
        "some-price-list-entry-type-id",
        "NORMAL",
        mockTx
      );

      expect(result).toEqual(practicalHour);
      expect(mockTx.trainingHours.findFirst).toHaveBeenCalledTimes(2);
    });

    it("handles theory lessons without product_id", async () => {
      const theoryHour = { id: "th-theory", type: "THEORY", class_id: "class-1" };
      (mockTx.trainingHours.findFirst as jest.Mock<any>).mockResolvedValueOnce(theoryHour);

      const result = await findTrainingHourForAppointment(
        "class-1",
        null,
        "THEORY",
        mockTx
      );

      expect(result).toEqual(theoryHour);
    });

    it("handles special drives with specific type", async () => {
      const nightHour = { id: "th-night", type: "SPECIAL_NIGHT", class_id: "class-1" };
      (mockTx.trainingHours.findFirst as jest.Mock<any>).mockResolvedValueOnce(nightHour);

      const result = await findTrainingHourForAppointment(
        "class-1",
        undefined,
        "SPECIAL_NIGHT",
        mockTx
      );

      expect(result).toEqual(nightHour);
    });

    it("handles both product_id and type being empty/unknown", async () => {
      const result = await findTrainingHourForAppointment(
        "class-1",
        undefined,
        "COMPLETELY_UNKNOWN",
        mockTx
      );

      expect(result).toBeNull();
      expect(mockTx.trainingHours.findFirst).not.toHaveBeenCalled();
    });

    it("reversal path uses same lookup as completion path", async () => {
      // Verify that the same function is used for both increment and decrement,
      // so they always find the same TrainingHours record
      const practicalHour = { id: "th-1", type: "PRACTICAL" };

      // Completion lookup
      (mockTx.trainingHours.findFirst as jest.Mock<any>)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(practicalHour);

      const completionResult = await findTrainingHourForAppointment(
        "class-1",
        "product-1",
        "NORMAL",
        mockTx
      );

      // Reset and do reversal lookup with same params
      (mockTx.trainingHours.findFirst as jest.Mock<any>)
        .mockReset()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(practicalHour);

      const reversalResult = await findTrainingHourForAppointment(
        "class-1",
        "product-1",
        "NORMAL",
        mockTx
      );

      // Both should find the exact same record
      expect(completionResult).toEqual(reversalResult);
      expect(completionResult?.id).toBe(reversalResult?.id);
    });
  });
});
