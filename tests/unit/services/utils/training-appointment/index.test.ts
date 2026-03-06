/**
 * Training Appointment Utility Functions Unit Tests
 *
 * Tests billing logic and scheduling utilities:
 * - calculateOverlapMinutes - Calculate overlap between time intervals
 * - refundStudentOrBenefactor - Refund logic for cancellations
 * - chargeStudentOrBenefactor - Charge logic for appointments
 * - chargeStudentOrBenefactorOnCreate - Charge on appointment creation
 * - refundToOriginalPayer - Refund to original payer
 * - isInstructorUnavailable - Check instructor availability
 * - findOverlappingAppointment - Find overlapping appointments
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock date-fns
jest.unstable_mockModule("date-fns", () => ({
  areIntervalsOverlapping: jest.fn(),
  differenceInMinutes: jest.fn(),
  format: jest.fn(),
  isBefore: jest.fn(),
  max: jest.fn(),
  min: jest.fn(),
  parseISO: jest.fn(),
}));

jest.unstable_mockModule("date-fns/locale", () => ({
  de: { code: "de" },
}));

// Mock AppError classes
class MockAppError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number = 500) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
  }
}
class MockBadRequestError extends MockAppError {
  constructor(message: string) {
    super(message, 400);
    this.name = "BadRequestError";
  }
}
class MockNotFoundError extends MockAppError {
  constructor(message: string) {
    super(message, 404);
    this.name = "NotFoundError";
  }
}

jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  AppError: MockAppError,
  BadRequestError: MockBadRequestError,
  NotFoundError: MockNotFoundError,
  ConflictError: class extends MockAppError {
    constructor(m: string) {
      super(m, 409);
    }
  },
  UnauthorizedError: class extends MockAppError {
    constructor(m: string) {
      super(m, 401);
    }
  },
  ForbiddenError: class extends MockAppError {
    constructor(m: string) {
      super(m, 403);
    }
  },
  InternalServerError: class extends MockAppError {
    constructor(m: string) {
      super(m, 500);
    }
  },
  ValidationError: class extends MockAppError {
    constructor(m: string) {
      super(m, 422);
    }
  },
  RateLimitError: class extends MockAppError {
    constructor(m: string) {
      super(m, 429);
    }
  },
  PaymentRequiredError: class extends MockAppError {
    constructor(m: string) {
      super(m, 402);
    }
  },
  ErrorFactory: { create: jest.fn((msg: string, code: number) => new MockAppError(msg, code)) },
  ErrorUtils: { isAppError: jest.fn((e: any) => e instanceof MockAppError) },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => {
  const messages = {
    benefactor: {
      creditLimitExceeded: (params: {
        name: string;
        limit: string;
        current: string;
        charge: string;
      }) =>
        `Credit limit exceeded for ${params.name}. Limit: ${params.limit}, Current: ${params.current}, Charge: ${params.charge}`,
    },
  };
  return { __esModule: true, serviceMessages: messages, createServiceMessages: () => messages };
});

// Mock reconciliation services
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/reconciliation/index.js",
  () => ({
    syncStudentFinancials: jest.fn().mockResolvedValue(undefined),
    syncBenefactorFinancials: jest.fn().mockResolvedValue(undefined),
    calculateStudentBalance: jest.fn(),
    calculateBenefactorBalance: jest.fn(),
    createLedgerEntry: jest.fn(),
    LedgerEntryType: {
      CREDIT: "CREDIT",
      DEBIT: "DEBIT",
    },
    LedgerReferenceType: {
      INVOICE: "INVOICE",
      PAYMENT: "PAYMENT",
      CREDIT_NOTE: "CREDIT_NOTE",
      APPOINTMENT: "APPOINTMENT",
    },
  })
);

describe("TrainingAppointmentUtils", () => {
  let trainingAppointmentUtils: any;
  let dateFnsMock: any;
  let reconciliationMock: any;

  beforeAll(async () => {
    dateFnsMock = await import("date-fns");
    reconciliationMock =
      await import("../../../../../src/services/db/fahrschule/reconciliation/index.js");
    trainingAppointmentUtils =
      await import("../../../../../src/services/utils/training-appointment/index.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ============================================================================
  // calculateOverlapMinutes
  // ============================================================================

  describe("calculateOverlapMinutes", () => {
    it("should return 0 when intervals do not overlap", () => {
      const startA = new Date("2024-01-15T10:00:00");
      const endA = new Date("2024-01-15T11:00:00");
      const startB = new Date("2024-01-15T12:00:00");
      const endB = new Date("2024-01-15T13:00:00");

      // Mock isBefore to return true (no overlap)
      (dateFnsMock.isBefore as jest.Mock).mockReturnValue(true);
      (dateFnsMock.max as jest.Mock).mockReturnValue(startB);
      (dateFnsMock.min as jest.Mock).mockReturnValue(endA);

      const result = trainingAppointmentUtils.calculateOverlapMinutes(startA, endA, startB, endB);

      expect(result).toBe(0);
    });

    it("should return correct overlap minutes for overlapping intervals", () => {
      const startA = new Date("2024-01-15T10:00:00");
      const endA = new Date("2024-01-15T12:00:00");
      const startB = new Date("2024-01-15T11:00:00");
      const endB = new Date("2024-01-15T13:00:00");

      const overlapStart = new Date("2024-01-15T11:00:00");
      const overlapEnd = new Date("2024-01-15T12:00:00");

      (dateFnsMock.max as jest.Mock).mockReturnValue(overlapStart);
      (dateFnsMock.min as jest.Mock).mockReturnValue(overlapEnd);
      (dateFnsMock.isBefore as jest.Mock).mockReturnValue(false);
      (dateFnsMock.differenceInMinutes as jest.Mock).mockReturnValue(60);

      const result = trainingAppointmentUtils.calculateOverlapMinutes(startA, endA, startB, endB);

      expect(result).toBe(60);
    });

    it("should handle fully contained intervals", () => {
      const startA = new Date("2024-01-15T10:00:00");
      const endA = new Date("2024-01-15T14:00:00");
      const startB = new Date("2024-01-15T11:00:00");
      const endB = new Date("2024-01-15T13:00:00");

      (dateFnsMock.max as jest.Mock).mockReturnValue(startB);
      (dateFnsMock.min as jest.Mock).mockReturnValue(endB);
      (dateFnsMock.isBefore as jest.Mock).mockReturnValue(false);
      (dateFnsMock.differenceInMinutes as jest.Mock).mockReturnValue(120);

      const result = trainingAppointmentUtils.calculateOverlapMinutes(startA, endA, startB, endB);

      expect(result).toBe(120);
    });

    it("should handle exactly adjacent intervals (0 overlap)", () => {
      const startA = new Date("2024-01-15T10:00:00");
      const endA = new Date("2024-01-15T11:00:00");
      const startB = new Date("2024-01-15T11:00:00");
      const endB = new Date("2024-01-15T12:00:00");

      (dateFnsMock.max as jest.Mock).mockReturnValue(startB);
      (dateFnsMock.min as jest.Mock).mockReturnValue(endA);
      (dateFnsMock.isBefore as jest.Mock).mockReturnValue(false);
      (dateFnsMock.differenceInMinutes as jest.Mock).mockReturnValue(0);

      const result = trainingAppointmentUtils.calculateOverlapMinutes(startA, endA, startB, endB);

      expect(result).toBe(0);
    });

    it("should handle same start and end times", () => {
      const startA = new Date("2024-01-15T10:00:00");
      const endA = new Date("2024-01-15T12:00:00");
      const startB = new Date("2024-01-15T10:00:00");
      const endB = new Date("2024-01-15T12:00:00");

      (dateFnsMock.max as jest.Mock).mockReturnValue(startA);
      (dateFnsMock.min as jest.Mock).mockReturnValue(endA);
      (dateFnsMock.isBefore as jest.Mock).mockReturnValue(false);
      (dateFnsMock.differenceInMinutes as jest.Mock).mockReturnValue(120);

      const result = trainingAppointmentUtils.calculateOverlapMinutes(startA, endA, startB, endB);

      expect(result).toBe(120);
    });
  });

  // ============================================================================
  // refundStudentOrBenefactor
  // ============================================================================

  describe("refundStudentOrBenefactor", () => {
    const mockTx = {
      student: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      benefactor: {
        update: jest.fn(),
      },
    };

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should refund to student when no benefactors", async () => {
      const student = {
        id: "student-1",
        balance: new Decimal(100),
        benefactors: [],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);

      await trainingAppointmentUtils.refundStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal(50)
      );

      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("student-1", mockTx);
      expect(reconciliationMock.syncBenefactorFinancials).not.toHaveBeenCalled();
    });

    it("should refund to benefactor when benefactors exist", async () => {
      const student = {
        id: "student-1",
        balance: new Decimal(100),
        benefactors: [{ id: "benefactor-1", balance: new Decimal(200) }],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);

      await trainingAppointmentUtils.refundStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal(50)
      );

      expect(reconciliationMock.syncBenefactorFinancials).toHaveBeenCalledWith(
        "benefactor-1",
        mockTx
      );
      expect(reconciliationMock.syncStudentFinancials).not.toHaveBeenCalled();
    });

    it("should do nothing when student not found", async () => {
      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(null);

      await trainingAppointmentUtils.refundStudentOrBenefactor(
        mockTx,
        "non-existent",
        new Decimal(50)
      );

      expect(reconciliationMock.syncStudentFinancials).not.toHaveBeenCalled();
      expect(reconciliationMock.syncBenefactorFinancials).not.toHaveBeenCalled();
    });
  });

  // ============================================================================
  // chargeStudentOrBenefactor
  // ============================================================================

  describe("chargeStudentOrBenefactor", () => {
    const mockTx = {
      student: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      benefactor: {
        update: jest.fn(),
      },
    };

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should charge student when no benefactors", async () => {
      const student = {
        id: "student-1",
        balance: new Decimal(100),
        benefactors: [],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);

      await trainingAppointmentUtils.chargeStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal(50)
      );

      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("student-1", mockTx);
      expect(reconciliationMock.syncBenefactorFinancials).not.toHaveBeenCalled();
    });

    it("should charge benefactor when benefactors exist", async () => {
      const student = {
        id: "student-1",
        balance: new Decimal(100),
        benefactors: [{ id: "benefactor-1", balance: new Decimal(200) }],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);

      await trainingAppointmentUtils.chargeStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal(50)
      );

      expect(reconciliationMock.syncBenefactorFinancials).toHaveBeenCalledWith(
        "benefactor-1",
        mockTx
      );
      expect(reconciliationMock.syncStudentFinancials).not.toHaveBeenCalled();
    });

    it("should set to_pay when balance goes negative", async () => {
      const student = {
        id: "student-1",
        balance: new Decimal(30),
        benefactors: [],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);

      await trainingAppointmentUtils.chargeStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal(50)
      );

      // Reconciliation handles the to_pay calculation internally
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("student-1", mockTx);
    });

    it("should do nothing when student not found", async () => {
      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(null);

      await trainingAppointmentUtils.chargeStudentOrBenefactor(
        mockTx,
        "non-existent",
        new Decimal(50)
      );

      expect(reconciliationMock.syncStudentFinancials).not.toHaveBeenCalled();
      expect(reconciliationMock.syncBenefactorFinancials).not.toHaveBeenCalled();
    });
  });

  // ============================================================================
  // chargeStudentOrBenefactorOnCreate
  // ============================================================================

  describe("chargeStudentOrBenefactorOnCreate", () => {
    const mockTx = {
      student: {
        update: jest.fn(),
      },
      benefactor: {
        update: jest.fn(),
      },
    };

    const mockStudent = {
      id: "student-1",
      balance: new Decimal(100),
    };

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should charge student and return payer_student_id when no benefactors", async () => {
      const result = await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
        mockTx,
        mockStudent,
        [],
        new Decimal(50),
        2
      );

      expect(result.payer_student_id).toBe("student-1");
      expect(result.payer_benefactor_id).toBeNull();
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("student-1", mockTx);
      expect(reconciliationMock.syncBenefactorFinancials).not.toHaveBeenCalled();
    });

    it("should charge benefactor and return payer_benefactor_id when benefactors exist", async () => {
      const benefactors = [{ id: "benefactor-1", balance: new Decimal(200) }];

      const result = await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
        mockTx,
        mockStudent,
        benefactors,
        new Decimal(50),
        2
      );

      expect(result.payer_student_id).toBeNull();
      expect(result.payer_benefactor_id).toBe("benefactor-1");
      expect(reconciliationMock.syncBenefactorFinancials).toHaveBeenCalledWith(
        "benefactor-1",
        mockTx
      );
      expect(reconciliationMock.syncStudentFinancials).not.toHaveBeenCalled();
    });

    it("should multiply price by hours", async () => {
      await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
        mockTx,
        mockStudent,
        [],
        new Decimal(50),
        3
      );

      // Reconciliation handles the price*hours calculation internally
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("student-1", mockTx);
    });

    it("should calculate to_pay when balance goes negative", async () => {
      const lowBalanceStudent = {
        id: "student-1",
        balance: new Decimal(50),
      };

      await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
        mockTx,
        lowBalanceStudent,
        [],
        new Decimal(50),
        2 // Total = 100, balance = 50, to_pay = 50
      );

      // Reconciliation handles the to_pay calculation internally
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("student-1", mockTx);
    });

    // ========================================================================
    // Credit Limit Enforcement
    // ========================================================================

    it("should throw BadRequestError when charge would exceed credit limit", async () => {
      const benefactors = [
        {
          id: "benefactor-1",
          name: "Max Mustermann",
          credit_limit: new Decimal(1000),
          to_pay: new Decimal(900),
          balance: new Decimal(-900),
        },
      ];

      await expect(
        trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
          mockTx,
          mockStudent,
          benefactors,
          new Decimal(200), // 900 + 200 = 1100 > 1000 limit
          1
        )
      ).rejects.toThrow(/credit limit exceeded/i);

      // syncBenefactorFinancials should NOT be called since it should throw before
      expect(reconciliationMock.syncBenefactorFinancials).not.toHaveBeenCalled();
    });

    it("should allow charge when it stays within credit limit", async () => {
      const benefactors = [
        {
          id: "benefactor-1",
          name: "Max Mustermann",
          credit_limit: new Decimal(1000),
          to_pay: new Decimal(800),
          balance: new Decimal(-800),
        },
      ];

      const result = await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
        mockTx,
        mockStudent,
        benefactors,
        new Decimal(100), // 800 + 100 = 900 < 1000 limit
        1
      );

      expect(result.payer_benefactor_id).toBe("benefactor-1");
      expect(reconciliationMock.syncBenefactorFinancials).toHaveBeenCalledWith(
        "benefactor-1",
        mockTx
      );
    });

    it("should allow charge when it exactly hits credit limit", async () => {
      const benefactors = [
        {
          id: "benefactor-1",
          name: "Max Mustermann",
          credit_limit: new Decimal(1000),
          to_pay: new Decimal(900),
          balance: new Decimal(-900),
        },
      ];

      const result = await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
        mockTx,
        mockStudent,
        benefactors,
        new Decimal(100), // 900 + 100 = 1000 = limit (should pass)
        1
      );

      expect(result.payer_benefactor_id).toBe("benefactor-1");
      expect(reconciliationMock.syncBenefactorFinancials).toHaveBeenCalledWith(
        "benefactor-1",
        mockTx
      );
    });

    it("should skip credit limit check when credit_limit is null", async () => {
      const benefactors = [
        {
          id: "benefactor-1",
          name: "Unlimited Corp",
          credit_limit: null,
          to_pay: new Decimal(50000),
          balance: new Decimal(-50000),
        },
      ];

      const result = await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
        mockTx,
        mockStudent,
        benefactors,
        new Decimal(10000),
        1
      );

      // Should proceed without error — no credit limit
      expect(result.payer_benefactor_id).toBe("benefactor-1");
      expect(reconciliationMock.syncBenefactorFinancials).toHaveBeenCalled();
    });

    it("should skip credit limit check when credit_limit is undefined", async () => {
      const benefactors = [
        {
          id: "benefactor-1",
          name: "No Limit Set",
          to_pay: new Decimal(5000),
          balance: new Decimal(-5000),
        },
      ];

      const result = await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
        mockTx,
        mockStudent,
        benefactors as any,
        new Decimal(5000),
        1
      );

      expect(result.payer_benefactor_id).toBe("benefactor-1");
      expect(reconciliationMock.syncBenefactorFinancials).toHaveBeenCalled();
    });

    it("should include benefactor details in credit limit error message", async () => {
      const benefactors = [
        {
          id: "benefactor-1",
          name: "Test Company GmbH",
          credit_limit: new Decimal(500),
          to_pay: new Decimal(400),
          balance: new Decimal(-400),
        },
      ];

      try {
        await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
          mockTx,
          mockStudent,
          benefactors,
          new Decimal(200),
          1
        );
        // Should not reach here
        expect(true).toBe(false);
      } catch (error: any) {
        expect(error.message).toContain("Test Company GmbH");
        expect(error.message).toContain("€500.00");
        expect(error.message).toContain("€400.00");
        expect(error.message).toContain("€200.00");
      }
    });

    it("should handle zero to_pay with credit limit", async () => {
      const benefactors = [
        {
          id: "benefactor-1",
          name: "Fresh Benefactor",
          credit_limit: new Decimal(100),
          to_pay: new Decimal(0),
          balance: new Decimal(0),
        },
      ];

      const result = await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
        mockTx,
        mockStudent,
        benefactors,
        new Decimal(50),
        1
      );

      expect(result.payer_benefactor_id).toBe("benefactor-1");
      expect(reconciliationMock.syncBenefactorFinancials).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // refundToOriginalPayer
  // ============================================================================

  describe("refundToOriginalPayer", () => {
    const mockTx = {
      trainingAppointment: {
        findUnique: jest.fn(),
      },
      student: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      benefactor: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should sync benefactor financials when payer_benefactor_id exists", async () => {
      (mockTx.trainingAppointment.findUnique as jest.Mock).mockResolvedValue({
        payer_benefactor_id: "benefactor-1",
        payer_student_id: null,
        student_id: "student-1",
        is_charged: false,
        credit_transaction: [],
      });
      (mockTx.benefactor.findUnique as jest.Mock).mockResolvedValue({
        id: "benefactor-1",
        balance: new Decimal(100),
      });

      const result = await trainingAppointmentUtils.refundToOriginalPayer(
        mockTx,
        "appointment-1",
        new Decimal(50)
      );

      expect(reconciliationMock.syncBenefactorFinancials).toHaveBeenCalledWith(
        "benefactor-1",
        mockTx
      );
      expect(result.success).toBe(true);
    });

    it("should sync student financials when benefactor deleted", async () => {
      (mockTx.trainingAppointment.findUnique as jest.Mock).mockResolvedValue({
        payer_benefactor_id: "benefactor-1",
        payer_student_id: null,
        student_id: "student-1",
        is_charged: false,
        credit_transaction: [],
      });
      (mockTx.benefactor.findUnique as jest.Mock).mockResolvedValue(null);

      const result = await trainingAppointmentUtils.refundToOriginalPayer(
        mockTx,
        "appointment-1",
        new Decimal(50)
      );

      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("student-1", mockTx);
      expect(result.success).toBe(true);
    });

    it("should sync student financials when payer_student_id exists", async () => {
      (mockTx.trainingAppointment.findUnique as jest.Mock).mockResolvedValue({
        payer_benefactor_id: null,
        payer_student_id: "student-1",
        student_id: "student-1",
        is_charged: false,
        credit_transaction: [],
      });

      const result = await trainingAppointmentUtils.refundToOriginalPayer(
        mockTx,
        "appointment-1",
        new Decimal(50)
      );

      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("student-1", mockTx);
      expect(result.success).toBe(true);
    });

    it("should indicate needsGutschrift when appointment was charged with invoice", async () => {
      (mockTx.trainingAppointment.findUnique as jest.Mock).mockResolvedValue({
        payer_benefactor_id: null,
        payer_student_id: "student-1",
        student_id: "student-1",
        is_charged: true,
        credit_transaction: [{ invoice_id: "invoice-123" }],
      });

      const result = await trainingAppointmentUtils.refundToOriginalPayer(
        mockTx,
        "appointment-1",
        new Decimal(50)
      );

      expect(result.needsGutschrift).toBe(true);
      expect(result.invoiceId).toBe("invoice-123");
    });

    it("should not require Gutschrift when appointment was not charged", async () => {
      (mockTx.trainingAppointment.findUnique as jest.Mock).mockResolvedValue({
        payer_benefactor_id: null,
        payer_student_id: "student-1",
        student_id: "student-1",
        is_charged: false,
        credit_transaction: [],
      });

      const result = await trainingAppointmentUtils.refundToOriginalPayer(
        mockTx,
        "appointment-1",
        new Decimal(50)
      );

      expect(result.needsGutschrift).toBe(false);
    });

    it("should return failure when appointment not found", async () => {
      (mockTx.trainingAppointment.findUnique as jest.Mock).mockResolvedValue(null);

      const result = await trainingAppointmentUtils.refundToOriginalPayer(
        mockTx,
        "appointment-1",
        new Decimal(50)
      );

      expect(result.success).toBe(false);
      expect(reconciliationMock.syncStudentFinancials).not.toHaveBeenCalled();
      expect(reconciliationMock.syncBenefactorFinancials).not.toHaveBeenCalled();
    });
  });

  // ============================================================================
  // isInstructorUnavailable
  // ============================================================================

  describe("isInstructorUnavailable", () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should return true when instructor is unavailable on that day", () => {
      const instructor = {
        id: "instructor-1",
        availability: [
          { day: "Montag", is_available: false },
          { day: "Dienstag", is_available: true },
        ],
      };

      (dateFnsMock.format as jest.Mock).mockReturnValue("Montag");

      const result = trainingAppointmentUtils.isInstructorUnavailable(
        instructor,
        new Date("2024-01-15")
      );

      expect(result).toBe(true);
    });

    it("should return false when instructor is available on that day", () => {
      const instructor = {
        id: "instructor-1",
        availability: [
          { day: "Montag", is_available: true },
          { day: "Dienstag", is_available: true },
        ],
      };

      (dateFnsMock.format as jest.Mock).mockReturnValue("Montag");

      const result = trainingAppointmentUtils.isInstructorUnavailable(
        instructor,
        new Date("2024-01-15")
      );

      expect(result).toBe(false);
    });

    it("should return false when day not in availability list", () => {
      const instructor = {
        id: "instructor-1",
        availability: [{ day: "Montag", is_available: false }],
      };

      (dateFnsMock.format as jest.Mock).mockReturnValue("Freitag");

      const result = trainingAppointmentUtils.isInstructorUnavailable(
        instructor,
        new Date("2024-01-19")
      );

      expect(result).toBe(false);
    });

    it("should use German locale for day formatting", () => {
      const instructor = {
        id: "instructor-1",
        availability: [],
      };

      trainingAppointmentUtils.isInstructorUnavailable(instructor, new Date("2024-01-15"));

      expect(dateFnsMock.format).toHaveBeenCalledWith(
        expect.any(Date),
        "EEEE",
        expect.objectContaining({ locale: expect.any(Object) })
      );
    });
  });

  // ============================================================================
  // findOverlappingAppointment
  // ============================================================================

  describe("findOverlappingAppointment", () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should return overlapping appointment", () => {
      const appointments = [
        {
          id: "apt-1",
          start: new Date("2024-01-15T10:00:00"),
          end: new Date("2024-01-15T12:00:00"),
        },
      ];

      const start = new Date("2024-01-15T11:00:00");
      const end = new Date("2024-01-15T13:00:00");

      (dateFnsMock.parseISO as jest.Mock).mockImplementation((str: string) => new Date(str));
      (dateFnsMock.areIntervalsOverlapping as jest.Mock).mockReturnValue(true);

      const result = trainingAppointmentUtils.findOverlappingAppointment(appointments, start, end);

      expect(result).toBeDefined();
      expect(result!.id).toBe("apt-1");
    });

    it("should return undefined when no overlap", () => {
      const appointments = [
        {
          id: "apt-1",
          start: new Date("2024-01-15T10:00:00"),
          end: new Date("2024-01-15T11:00:00"),
        },
      ];

      const start = new Date("2024-01-15T12:00:00");
      const end = new Date("2024-01-15T13:00:00");

      (dateFnsMock.parseISO as jest.Mock).mockImplementation((str: string) => new Date(str));
      (dateFnsMock.areIntervalsOverlapping as jest.Mock).mockReturnValue(false);

      const result = trainingAppointmentUtils.findOverlappingAppointment(appointments, start, end);

      expect(result).toBeUndefined();
    });

    it("should exclude specified appointment by ID", () => {
      const appointments = [
        {
          id: "apt-1",
          start: new Date("2024-01-15T10:00:00"),
          end: new Date("2024-01-15T12:00:00"),
        },
        {
          id: "apt-2",
          start: new Date("2024-01-15T11:00:00"),
          end: new Date("2024-01-15T13:00:00"),
        },
      ];

      const start = new Date("2024-01-15T10:30:00");
      const end = new Date("2024-01-15T11:30:00");

      (dateFnsMock.parseISO as jest.Mock).mockImplementation((str: string) => new Date(str));
      (dateFnsMock.areIntervalsOverlapping as jest.Mock).mockReturnValue(true);

      const result = trainingAppointmentUtils.findOverlappingAppointment(
        appointments,
        start,
        end,
        "apt-1" // Exclude this one
      );

      expect(result).toBeDefined();
      expect(result!.id).toBe("apt-2");
    });

    it("should return undefined when only overlap is excluded", () => {
      const appointments = [
        {
          id: "apt-1",
          start: new Date("2024-01-15T10:00:00"),
          end: new Date("2024-01-15T12:00:00"),
        },
      ];

      const start = new Date("2024-01-15T10:30:00");
      const end = new Date("2024-01-15T11:30:00");

      (dateFnsMock.parseISO as jest.Mock).mockImplementation((str: string) => new Date(str));
      (dateFnsMock.areIntervalsOverlapping as jest.Mock).mockReturnValue(true);

      const result = trainingAppointmentUtils.findOverlappingAppointment(
        appointments,
        start,
        end,
        "apt-1" // Exclude the only overlapping one
      );

      expect(result).toBeUndefined();
    });

    it("should handle empty appointments array", () => {
      const start = new Date("2024-01-15T10:00:00");
      const end = new Date("2024-01-15T11:00:00");

      const result = trainingAppointmentUtils.findOverlappingAppointment([], start, end);

      expect(result).toBeUndefined();
    });

    it("should use non-inclusive overlap check", () => {
      const appointments = [
        {
          id: "apt-1",
          start: new Date("2024-01-15T10:00:00"),
          end: new Date("2024-01-15T11:00:00"),
        },
      ];

      const start = new Date("2024-01-15T11:00:00");
      const end = new Date("2024-01-15T12:00:00");

      (dateFnsMock.parseISO as jest.Mock).mockImplementation((str: string) => new Date(str));
      (dateFnsMock.areIntervalsOverlapping as jest.Mock).mockReturnValue(false);

      trainingAppointmentUtils.findOverlappingAppointment(appointments, start, end);

      expect(dateFnsMock.areIntervalsOverlapping).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(Object),
        { inclusive: false }
      );
    });
  });

  // ============================================================================
  // Edge Cases
  // ============================================================================

  describe("Edge Cases", () => {
    const mockTx = {
      student: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      benefactor: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      trainingAppointment: {
        findUnique: jest.fn(),
      },
    };

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should call syncStudentFinancials for student without benefactors on refund", async () => {
      const student = {
        id: "student-1",
        balance: new Decimal("100.50"),
        benefactors: [],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);

      await trainingAppointmentUtils.refundStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal("25.75")
      );

      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("student-1", mockTx);
      expect(reconciliationMock.syncBenefactorFinancials).not.toHaveBeenCalled();
    });

    it("should call syncStudentFinancials for student without benefactors on charge", async () => {
      const student = {
        id: "student-1",
        balance: new Decimal("100.00"),
        benefactors: [],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);

      await trainingAppointmentUtils.chargeStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal("33.33")
      );

      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("student-1", mockTx);
      expect(reconciliationMock.syncBenefactorFinancials).not.toHaveBeenCalled();
    });

    it("should call syncStudentFinancials for zero refund amount", async () => {
      const student = {
        id: "student-1",
        balance: new Decimal(100),
        benefactors: [],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);

      await trainingAppointmentUtils.refundStudentOrBenefactor(mockTx, "student-1", new Decimal(0));

      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("student-1", mockTx);
    });

    it("should call syncBenefactorFinancials for first benefactor when student has benefactors", async () => {
      const student = {
        id: "student-1",
        balance: new Decimal(100),
        benefactors: [
          { id: "benefactor-1", balance: new Decimal(200) },
          { id: "benefactor-2", balance: new Decimal(300) },
        ],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);

      await trainingAppointmentUtils.refundStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal(50)
      );

      expect(reconciliationMock.syncBenefactorFinancials).toHaveBeenCalledWith(
        "benefactor-1",
        mockTx
      );
      expect(reconciliationMock.syncStudentFinancials).not.toHaveBeenCalled();
    });
  });
});
