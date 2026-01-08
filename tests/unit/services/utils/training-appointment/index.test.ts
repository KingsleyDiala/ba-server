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

describe("TrainingAppointmentUtils", () => {
  let trainingAppointmentUtils: any;
  let dateFnsMock: any;

  beforeAll(async () => {
    dateFnsMock = await import("date-fns");
    trainingAppointmentUtils = await import(
      "../../../../../src/services/utils/training-appointment/index.js"
    );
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
        balance: new Decimal(100),
        benefactors: [],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);
      (mockTx.student.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.refundStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal(50)
      );

      expect(mockTx.student.update).toHaveBeenCalledWith({
        where: { id: "student-1" },
        data: {
          balance: { increment: new Decimal(50) },
          to_pay: { decrement: new Decimal(50) },
        },
      });
    });

    it("should refund to benefactor when benefactors exist", async () => {
      const student = {
        balance: new Decimal(100),
        benefactors: [{ id: "benefactor-1", balance: new Decimal(200) }],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);
      (mockTx.benefactor.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.refundStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal(50)
      );

      expect(mockTx.benefactor.update).toHaveBeenCalledWith({
        where: { id: "benefactor-1" },
        data: {
          balance: { increment: new Decimal(50) },
          to_pay: { decrement: new Decimal(50) },
        },
      });
    });

    it("should do nothing when student not found", async () => {
      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(null);

      await trainingAppointmentUtils.refundStudentOrBenefactor(
        mockTx,
        "non-existent",
        new Decimal(50)
      );

      expect(mockTx.student.update).not.toHaveBeenCalled();
      expect(mockTx.benefactor.update).not.toHaveBeenCalled();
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
        balance: new Decimal(100),
        benefactors: [],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);
      (mockTx.student.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.chargeStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal(50)
      );

      expect(mockTx.student.update).toHaveBeenCalled();
      const updateCall = mockTx.student.update.mock.calls[0][0];
      expect(updateCall.where.id).toBe("student-1");
      expect(updateCall.data.balance.decrement.toNumber()).toBe(50);
      expect(updateCall.data.to_pay.toNumber()).toBe(0);
    });

    it("should charge benefactor when benefactors exist", async () => {
      const student = {
        balance: new Decimal(100),
        benefactors: [{ id: "benefactor-1", balance: new Decimal(200) }],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);
      (mockTx.benefactor.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.chargeStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal(50)
      );

      expect(mockTx.benefactor.update).toHaveBeenCalled();
      const updateCall = mockTx.benefactor.update.mock.calls[0][0];
      expect(updateCall.where.id).toBe("benefactor-1");
      expect(updateCall.data.balance.decrement.toNumber()).toBe(50);
      expect(updateCall.data.to_pay.toNumber()).toBe(0);
    });

    it("should set to_pay when balance goes negative", async () => {
      const student = {
        balance: new Decimal(30),
        benefactors: [],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);
      (mockTx.student.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.chargeStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal(50)
      );

      const updateCall = mockTx.student.update.mock.calls[0][0];
      expect(updateCall.data.to_pay.toNumber()).toBe(20); // 30 - 50 = -20, abs = 20
    });

    it("should do nothing when student not found", async () => {
      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(null);

      await trainingAppointmentUtils.chargeStudentOrBenefactor(
        mockTx,
        "non-existent",
        new Decimal(50)
      );

      expect(mockTx.student.update).not.toHaveBeenCalled();
      expect(mockTx.benefactor.update).not.toHaveBeenCalled();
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
      (mockTx.student.update as jest.Mock).mockResolvedValue({});

      const result = await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
        mockTx,
        mockStudent,
        [],
        new Decimal(50),
        2
      );

      expect(result.payer_student_id).toBe("student-1");
      expect(result.payer_benefactor_id).toBeNull();
      expect(mockTx.student.update).toHaveBeenCalled();
    });

    it("should charge benefactor and return payer_benefactor_id when benefactors exist", async () => {
      const benefactors = [{ id: "benefactor-1", balance: new Decimal(200) }];

      (mockTx.benefactor.update as jest.Mock).mockResolvedValue({});

      const result = await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
        mockTx,
        mockStudent,
        benefactors,
        new Decimal(50),
        2
      );

      expect(result.payer_student_id).toBeNull();
      expect(result.payer_benefactor_id).toBe("benefactor-1");
      expect(mockTx.benefactor.update).toHaveBeenCalled();
    });

    it("should multiply price by hours", async () => {
      (mockTx.student.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
        mockTx,
        mockStudent,
        [],
        new Decimal(50),
        3
      );

      const updateCall = mockTx.student.update.mock.calls[0][0];
      // Price = 50 * 3 = 150
      expect(updateCall.data.balance.decrement.toNumber()).toBe(150);
    });

    it("should calculate to_pay when balance goes negative", async () => {
      const lowBalanceStudent = {
        id: "student-1",
        balance: new Decimal(50),
      };

      (mockTx.student.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.chargeStudentOrBenefactorOnCreate(
        mockTx,
        lowBalanceStudent,
        [],
        new Decimal(50),
        2 // Total = 100, balance = 50, to_pay = 50
      );

      const updateCall = mockTx.student.update.mock.calls[0][0];
      expect(updateCall.data.to_pay.toNumber()).toBe(50);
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

    it("should refund to benefactor when payer_benefactor_id exists", async () => {
      (mockTx.trainingAppointment.findUnique as jest.Mock).mockResolvedValue({
        payer_benefactor_id: "benefactor-1",
        payer_student_id: null,
        student_id: "student-1",
      });
      (mockTx.benefactor.findUnique as jest.Mock).mockResolvedValue({
        id: "benefactor-1",
        balance: new Decimal(100),
      });
      (mockTx.benefactor.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.refundToOriginalPayer(
        mockTx,
        "appointment-1",
        new Decimal(50)
      );

      expect(mockTx.benefactor.update).toHaveBeenCalled();
      const updateCall = mockTx.benefactor.update.mock.calls[0][0];
      expect(updateCall.data.balance.toNumber()).toBe(150); // 100 + 50
    });

    it("should refund to student when benefactor deleted", async () => {
      (mockTx.trainingAppointment.findUnique as jest.Mock).mockResolvedValue({
        payer_benefactor_id: "benefactor-1",
        payer_student_id: null,
        student_id: "student-1",
      });
      (mockTx.benefactor.findUnique as jest.Mock).mockResolvedValue(null);
      (mockTx.student.findUnique as jest.Mock).mockResolvedValue({
        id: "student-1",
        balance: new Decimal(100),
      });
      (mockTx.student.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.refundToOriginalPayer(
        mockTx,
        "appointment-1",
        new Decimal(50)
      );

      expect(mockTx.student.update).toHaveBeenCalled();
    });

    it("should refund to student when payer_student_id exists", async () => {
      (mockTx.trainingAppointment.findUnique as jest.Mock).mockResolvedValue({
        payer_benefactor_id: null,
        payer_student_id: "student-1",
        student_id: "student-1",
      });
      (mockTx.student.findUnique as jest.Mock).mockResolvedValue({
        id: "student-1",
        balance: new Decimal(100),
      });
      (mockTx.student.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.refundToOriginalPayer(
        mockTx,
        "appointment-1",
        new Decimal(50)
      );

      expect(mockTx.student.update).toHaveBeenCalled();
      const updateCall = mockTx.student.update.mock.calls[0][0];
      expect(updateCall.data.balance.toNumber()).toBe(150);
    });

    it("should handle negative balance by setting to_pay to 0", async () => {
      (mockTx.trainingAppointment.findUnique as jest.Mock).mockResolvedValue({
        payer_benefactor_id: null,
        payer_student_id: "student-1",
        student_id: "student-1",
      });
      (mockTx.student.findUnique as jest.Mock).mockResolvedValue({
        id: "student-1",
        balance: new Decimal(-100), // Negative balance
      });
      (mockTx.student.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.refundToOriginalPayer(
        mockTx,
        "appointment-1",
        new Decimal(50)
      );

      const updateCall = mockTx.student.update.mock.calls[0][0];
      expect(updateCall.data.balance.toNumber()).toBe(-50); // -100 + 50 = -50
      expect(updateCall.data.to_pay.toNumber()).toBe(50); // abs(-50) = 50
    });

    it("should set to_pay to 0 when balance becomes positive", async () => {
      (mockTx.trainingAppointment.findUnique as jest.Mock).mockResolvedValue({
        payer_benefactor_id: null,
        payer_student_id: "student-1",
        student_id: "student-1",
      });
      (mockTx.student.findUnique as jest.Mock).mockResolvedValue({
        id: "student-1",
        balance: new Decimal(100),
      });
      (mockTx.student.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.refundToOriginalPayer(
        mockTx,
        "appointment-1",
        new Decimal(50)
      );

      const updateCall = mockTx.student.update.mock.calls[0][0];
      expect(updateCall.data.to_pay.toNumber()).toBe(0);
    });

    it("should do nothing when student not found", async () => {
      (mockTx.trainingAppointment.findUnique as jest.Mock).mockResolvedValue({
        payer_benefactor_id: null,
        payer_student_id: "student-1",
        student_id: "student-1",
      });
      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(null);

      await trainingAppointmentUtils.refundToOriginalPayer(
        mockTx,
        "appointment-1",
        new Decimal(50)
      );

      expect(mockTx.student.update).not.toHaveBeenCalled();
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
        availability: [
          { day: "Montag", is_available: false },
        ],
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

    it("should handle Decimal precision correctly in refunds", async () => {
      const student = {
        balance: new Decimal("100.50"),
        benefactors: [],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);
      (mockTx.student.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.refundStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal("25.75")
      );

      const updateCall = mockTx.student.update.mock.calls[0][0];
      expect(updateCall.data.balance.increment.toNumber()).toBe(25.75);
    });

    it("should handle Decimal precision correctly in charges", async () => {
      const student = {
        balance: new Decimal("100.00"),
        benefactors: [],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);
      (mockTx.student.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.chargeStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal("33.33")
      );

      const updateCall = mockTx.student.update.mock.calls[0][0];
      expect(updateCall.data.balance.decrement.toNumber()).toBe(33.33);
    });

    it("should handle zero refund amount", async () => {
      const student = {
        balance: new Decimal(100),
        benefactors: [],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);
      (mockTx.student.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.refundStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal(0)
      );

      const updateCall = mockTx.student.update.mock.calls[0][0];
      expect(updateCall.data.balance.increment.toNumber()).toBe(0);
    });

    it("should handle multiple benefactors (uses first)", async () => {
      const student = {
        balance: new Decimal(100),
        benefactors: [
          { id: "benefactor-1", balance: new Decimal(200) },
          { id: "benefactor-2", balance: new Decimal(300) },
        ],
      };

      (mockTx.student.findUnique as jest.Mock).mockResolvedValue(student);
      (mockTx.benefactor.update as jest.Mock).mockResolvedValue({});

      await trainingAppointmentUtils.refundStudentOrBenefactor(
        mockTx,
        "student-1",
        new Decimal(50)
      );

      const updateCall = mockTx.benefactor.update.mock.calls[0][0];
      expect(updateCall.where.id).toBe("benefactor-1");
    });
  });
});
