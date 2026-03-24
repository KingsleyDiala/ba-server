import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { addMinutes, subMinutes, addHours, subHours } from "date-fns";

/**
 * Helper to create a mock Decimal-like object for tests
 */
function mockDecimal(value: number) {
  return {
    toNumber: () => value,
    toString: () => value.toString(),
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
  };
}

// Mock Prisma client
const mockPrisma = {
  trainingAppointment: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  $transaction: jest.fn(),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock the training-appointment utils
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

// Mock the include-objects module
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/include-objects.js",
  () => ({
    __esModule: true,
    trainingAppointmentInclude: {
      student: true,
      instructor: true,
      vehicle: true,
      class: true,
    },
  })
);

// Mock the service-translation-helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
      idRequired: (entity: string) => `${entity} ID is required`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
    },
  },
  createServiceMessages: jest.fn().mockReturnValue({
    booking: {
      cannotStartTooEarly: (minutes: number) =>
        `Cannot start lesson more than ${minutes} minutes before scheduled time`,
      cannotStartNotPlanned: (status: string) =>
        `Cannot start lesson with status ${status}`,
      lessonStarted: () => "Lesson started successfully",
      cannotCompleteTooEarly: (minutes: number) =>
        `Cannot complete lesson more than ${minutes} minutes before end time`,
      cannotCompleteNotInProgress: (status: string) =>
        `Cannot complete lesson with status ${status}`,
      lessonCompleted: () => "Lesson completed successfully",
      cannotMarkNoShowNotInProgress: (status: string) =>
        `Cannot mark no-show with status ${status}`,
      studentMarkedNoShow: () => "Student marked as no-show",
      cannotCancelStatus: (status: string) => `Cannot cancel with status ${status}`,
      cannotCancelPastAppointment: () => "Cannot cancel past appointment",
      appointmentCancelled: () => "Appointment cancelled",
      appointmentCancelledWithFee: (feePercent: number) =>
        `Appointment cancelled with ${feePercent}% fee`,
      documentsNotSigned: (docs: string) =>
        `Following documents must be signed: ${docs}`,
    },
  }),
}));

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
    getSchedulingDefaults: jest.fn().mockResolvedValue({
      slotIncrementMinutes: 15,
      lessonDurationMinutes: 45,
      defaultStartTime: "08:00",
      defaultEndTime: "16:30",
      bookingRequestExpiryHours: 24,
      bookingWindowDays: 14,
      minimumNoticeHours: 0,
    }),
    // Dynamic mock that returns policy based on hoursUntilStart
    getCancellationPolicy: jest.fn().mockImplementation(async (_tx: any, hoursUntilStart: number, branchFallback: any) => {
      // Simulate real policy: use branch fallback logic
      const windowHours = branchFallback?.cancellation_window_hours ?? 24;
      const feePercent = branchFallback?.late_cancellation_fee_percent ?? 100;
      const isLate = hoursUntilStart < windowHours;
      return {
        feePercent: isLate ? feePercent : 0,
        isLateCancellation: isLate,
        matchedTier: isLate ? { hours_before: windowHours, fee_percent: feePercent } : undefined,
      };
    }),
  })
);

// Dynamic imports after mocks
let startLesson: any;
let completeLesson: any;
let markNoShow: any;
let cancelAppointment: any;
let START_LESSON_WINDOW_MINUTES: number;
let COMPLETE_LESSON_WINDOW_MINUTES: number;

beforeAll(async () => {
  const module = await import(
    "../../../../src/services/db/fahrschule/trainingAppointment.js"
  );
  startLesson = module.startLesson;
  completeLesson = module.completeLesson;
  markNoShow = module.markNoShow;
  cancelAppointment = module.cancelAppointment;
  START_LESSON_WINDOW_MINUTES = module.START_LESSON_WINDOW_MINUTES;
  COMPLETE_LESSON_WINDOW_MINUTES = module.COMPLETE_LESSON_WINDOW_MINUTES;
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("Appointment Action Functions", () => {
  // ==========================================================================
  // startLesson Tests
  // ==========================================================================
  describe("startLesson", () => {
    const mockInstructorId = "instructor-1";
    const mockAppointmentId = "appointment-1";

    it("should throw error if appointment not found", async () => {
      // Setup transaction to return null appointment
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(null),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(startLesson(mockAppointmentId, mockInstructorId)).rejects.toThrow(
        "Appointment not found"
      );
    });

    it("should throw error if instructor does not own the appointment", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: "different-instructor",
        status: "PLANNED",
        start: addMinutes(new Date(), 10),
        student: { documents: [] },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(startLesson(mockAppointmentId, mockInstructorId)).rejects.toThrow(
        "Appointment not found"
      );
    });

    it("should throw error if status is not PLANNED", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "COMPLETED",
        start: addMinutes(new Date(), 10),
        student: { documents: [] },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(startLesson(mockAppointmentId, mockInstructorId)).rejects.toThrow(
        "Cannot start lesson with status COMPLETED"
      );
    });

    it("should throw error if starting too early (more than 15 min before)", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "PLANNED",
        start: addMinutes(new Date(), 30), // 30 minutes in future
        student: { documents: [] },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(startLesson(mockAppointmentId, mockInstructorId)).rejects.toThrow(
        /Cannot start lesson more than \d+ minutes before/
      );
    });

    it("should throw error if student has unsigned required documents", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "PLANNED",
        start: addMinutes(new Date(), 5), // 5 minutes in future (within window)
        student: {
          documents: [
            {
              status: "GENERATED",
              template: {
                requires_signature: true,
                status: "ACTIVE",
                name: "Training Contract",
              },
            },
          ],
        },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(startLesson(mockAppointmentId, mockInstructorId)).rejects.toThrow(
        /documents must be signed/
      );
    });

    it("should successfully start a lesson within the time window", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "PLANNED",
        start: addMinutes(new Date(), 5), // 5 minutes in future
        student: { documents: [] },
      };

      const updatedAppointment = {
        ...appointment,
        status: "IN_PROGRESS",
        started_at: new Date(),
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn().mockResolvedValue(updatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await startLesson(mockAppointmentId, mockInstructorId);

      expect(result.success).toBe(true);
      expect(result.message).toContain("started");
      expect(result.appointment.status).toBe("IN_PROGRESS");
    });

    it("should allow starting a lesson that has already started (time passed)", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "PLANNED",
        start: subMinutes(new Date(), 10), // 10 minutes ago
        student: { documents: [] },
      };

      const updatedAppointment = {
        ...appointment,
        status: "IN_PROGRESS",
        started_at: new Date(),
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn().mockResolvedValue(updatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await startLesson(mockAppointmentId, mockInstructorId);

      expect(result.success).toBe(true);
      expect(result.appointment.status).toBe("IN_PROGRESS");
    });
  });

  // ==========================================================================
  // completeLesson Tests
  // ==========================================================================
  describe("completeLesson", () => {
    const mockInstructorId = "instructor-1";
    const mockAppointmentId = "appointment-1";

    it("should throw error if appointment not found", async () => {
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(null),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(
        completeLesson(mockAppointmentId, mockInstructorId)
      ).rejects.toThrow("Appointment not found");
    });

    it("should throw error if status is not IN_PROGRESS", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "PLANNED",
        end: addMinutes(new Date(), 30),
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(
        completeLesson(mockAppointmentId, mockInstructorId)
      ).rejects.toThrow("Cannot complete lesson with status PLANNED");
    });

    it("should throw error if completing too early (more than 15 min before end)", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "IN_PROGRESS",
        end: addMinutes(new Date(), 30), // 30 minutes until end
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(
        completeLesson(mockAppointmentId, mockInstructorId)
      ).rejects.toThrow(/Cannot complete lesson more than \d+ minutes before/);
    });

    it("should successfully complete a lesson within the time window", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "IN_PROGRESS",
        end: addMinutes(new Date(), 5), // 5 minutes until end
      };

      const updatedAppointment = {
        ...appointment,
        status: "COMPLETED",
        completed_at: new Date(),
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn().mockResolvedValue(updatedAppointment),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue({ mins_per_hour: 45 }),
          },
          stripePaymentIntent: {
            findFirst: jest.fn().mockResolvedValue(null),
          },
        };
        return callback(tx);
      });

      const result = await completeLesson(mockAppointmentId, mockInstructorId);

      expect(result.success).toBe(true);
      expect(result.message).toContain("completed");
      expect(result.appointment.status).toBe("COMPLETED");
    });

    it("should successfully complete a lesson after end time (overtime)", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "IN_PROGRESS",
        end: subMinutes(new Date(), 20), // 20 minutes past end time
      };

      const updatedAppointment = {
        ...appointment,
        status: "COMPLETED",
        completed_at: new Date(),
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn().mockResolvedValue(updatedAppointment),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue({ mins_per_hour: 45 }),
          },
          stripePaymentIntent: {
            findFirst: jest.fn().mockResolvedValue(null),
          },
        };
        return callback(tx);
      });

      const result = await completeLesson(mockAppointmentId, mockInstructorId);

      expect(result.success).toBe(true);
      expect(result.appointment.status).toBe("COMPLETED");
    });

    it("should include instructor notes when provided", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "IN_PROGRESS",
        end: addMinutes(new Date(), 5),
      };

      const notes = "Student did well on highway driving";
      const updatedAppointment = {
        ...appointment,
        status: "COMPLETED",
        completed_at: new Date(),
        instructor_notes: notes,
      };

      let capturedUpdateData: any;
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn().mockImplementation((args: any) => {
              capturedUpdateData = args.data;
              return updatedAppointment;
            }),
          },
          trainingHours: {
            findFirst: jest.fn().mockResolvedValue({ mins_per_hour: 45 }),
          },
          stripePaymentIntent: {
            findFirst: jest.fn().mockResolvedValue(null),
          },
        };
        return callback(tx);
      });

      await completeLesson(mockAppointmentId, mockInstructorId, notes);

      expect(capturedUpdateData.instructor_notes).toBe(notes);
    });
  });

  // ==========================================================================
  // markNoShow Tests
  // ==========================================================================
  describe("markNoShow", () => {
    const mockInstructorId = "instructor-1";
    const mockAppointmentId = "appointment-1";

    it("should throw error if appointment not found", async () => {
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(null),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(markNoShow(mockAppointmentId, mockInstructorId)).rejects.toThrow(
        "Appointment not found"
      );
    });

    it("should throw error if status is not IN_PROGRESS", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "PLANNED",
        instructor: { branches: [{ no_show_fee_percent: 100 }] },
        student: { benefactors: [] },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(markNoShow(mockAppointmentId, mockInstructorId)).rejects.toThrow(
        "Cannot mark no-show with status PLANNED"
      );
    });

    it("should successfully mark student as no-show", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "IN_PROGRESS",
        price: mockDecimal(50),
        instructor: { branches: [{ no_show_fee_percent: 100 }] },
        student: { benefactors: [] },
      };

      const updatedAppointment = {
        ...appointment,
        status: "NO_SHOW",
        completed_at: new Date(),
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn().mockResolvedValue(updatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await markNoShow(mockAppointmentId, mockInstructorId);

      expect(result.success).toBe(true);
      expect(result.message).toContain("no-show");
      expect(result.appointment.status).toBe("NO_SHOW");
      expect(result.feeApplied).toBe(true);
      expect(result.feePercent).toBe(100);
    });

    it("should use default fee percentage when branch config is missing", async () => {
      // Test with missing branch config - should default to 100%
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "IN_PROGRESS",
        price: mockDecimal(100),
        instructor: { branches: [] }, // No branch config
        student: { benefactors: [] },
      };

      const updatedAppointment = {
        ...appointment,
        status: "NO_SHOW",
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn().mockResolvedValue(updatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await markNoShow(mockAppointmentId, mockInstructorId);

      // Should default to 100% fee when branch config is missing
      expect(result.feePercent).toBe(100);
      expect(result.feeApplied).toBe(true);
    });

    it("should not apply fee when no price set", async () => {
      const appointment = {
        id: mockAppointmentId,
        instructor_id: mockInstructorId,
        status: "IN_PROGRESS",
        price: mockDecimal(0),
        instructor: { branches: [{ no_show_fee_percent: 100 }] },
        student: { benefactors: [] },
      };

      const updatedAppointment = {
        ...appointment,
        status: "NO_SHOW",
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn().mockResolvedValue(updatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await markNoShow(mockAppointmentId, mockInstructorId);

      expect(result.feeApplied).toBe(false);
    });
  });

  // ==========================================================================
  // cancelAppointment Tests
  // ==========================================================================
  describe("cancelAppointment", () => {
    const mockUserId = "user-1";
    const mockAppointmentId = "appointment-1";

    it("should throw error if appointment not found", async () => {
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(null),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(
        cancelAppointment(mockAppointmentId, mockUserId, "INSTRUCTOR")
      ).rejects.toThrow("Appointment not found");
    });

    it("should throw error if appointment is not PLANNED or PENDING", async () => {
      const appointment = {
        id: mockAppointmentId,
        status: "COMPLETED",
        start: addHours(new Date(), 48),
        instructor: { user: { id: mockUserId }, branches: [{}] },
        student: { user: { id: "student-user" }, benefactors: [] },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(
        cancelAppointment(mockAppointmentId, mockUserId, "INSTRUCTOR")
      ).rejects.toThrow("Cannot cancel with status COMPLETED");
    });

    it("should throw error if appointment is in the past", async () => {
      const appointment = {
        id: mockAppointmentId,
        status: "PLANNED",
        start: subHours(new Date(), 2), // 2 hours ago
        instructor: { user: { id: mockUserId }, branches: [{}] },
        student: { user: { id: "student-user" }, benefactors: [] },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn(),
          },
        };
        return callback(tx);
      });

      await expect(
        cancelAppointment(mockAppointmentId, mockUserId, "INSTRUCTOR")
      ).rejects.toThrow("Cannot cancel past appointment");
    });

    it("should successfully cancel with full refund outside 24h window", async () => {
      const appointment = {
        id: mockAppointmentId,
        status: "PLANNED",
        start: addHours(new Date(), 48), // 48 hours in future
        price: mockDecimal(100),
        instructor: {
          user: { id: mockUserId },
          branches: [{
            cancellation_window_hours: 24,
            late_cancellation_fee_percent: 100,
          }],
        },
        student: { user: { id: "student-user" }, benefactors: [] },
      };

      const updatedAppointment = {
        ...appointment,
        status: "CANCELLED",
        cancelled_at: new Date(),
        cancelled_by: "INSTRUCTOR",
        is_late_cancellation: false,
        is_payment_refunded: true,
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn().mockResolvedValue(updatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await cancelAppointment(
        mockAppointmentId,
        mockUserId,
        "INSTRUCTOR"
      );

      expect(result.success).toBe(true);
      expect(result.isLateCancellation).toBe(false);
      expect(result.appointment.status).toBe("CANCELLED");
    });

    it("should apply late cancellation fee within 24h window", async () => {
      // Use 100% fee to avoid partial refund that needs real Prisma.Decimal
      const appointment = {
        id: mockAppointmentId,
        status: "PLANNED",
        start: addHours(new Date(), 12), // 12 hours in future (within 24h window)
        price: mockDecimal(100),
        instructor: {
          user: { id: mockUserId },
          branches: [{
            cancellation_window_hours: 24,
            late_cancellation_fee_percent: 100, // Full fee, no partial refund
          }],
        },
        student: { user: { id: "student-user" }, benefactors: [] },
      };

      const updatedAppointment = {
        ...appointment,
        status: "CANCELLED",
        is_late_cancellation: true,
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn().mockResolvedValue(updatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await cancelAppointment(
        mockAppointmentId,
        mockUserId,
        "INSTRUCTOR"
      );

      expect(result.success).toBe(true);
      expect(result.isLateCancellation).toBe(true);
      expect(result.feePercent).toBe(100);
    });

    it("should detect late cancellation based on configured window hours", async () => {
      // Test with custom window (48 hours) and cancellation 36 hours before
      const appointment = {
        id: mockAppointmentId,
        status: "PLANNED",
        start: addHours(new Date(), 36), // 36 hours in future
        price: mockDecimal(100),
        instructor: {
          user: { id: mockUserId },
          branches: [{
            cancellation_window_hours: 48, // Custom 48-hour window
            late_cancellation_fee_percent: 100,
          }],
        },
        student: { user: { id: "student-user" }, benefactors: [] },
      };

      const updatedAppointment = {
        ...appointment,
        status: "CANCELLED",
        is_late_cancellation: true,
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn().mockResolvedValue(updatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await cancelAppointment(
        mockAppointmentId,
        mockUserId,
        "INSTRUCTOR"
      );

      // 36 hours is within 48-hour window, so it's late cancellation
      expect(result.isLateCancellation).toBe(true);
    });

    it("should allow student to cancel their own appointment", async () => {
      const studentUserId = "student-user-1";
      const appointment = {
        id: mockAppointmentId,
        status: "PLANNED",
        start: addHours(new Date(), 48),
        price: mockDecimal(100),
        instructor: {
          user: { id: "instructor-user" },
          branches: [{
            cancellation_window_hours: 24,
            late_cancellation_fee_percent: 100,
          }],
        },
        student: { user: { id: studentUserId }, benefactors: [] },
      };

      const updatedAppointment = {
        ...appointment,
        status: "CANCELLED",
        cancelled_by: "STUDENT",
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn().mockResolvedValue(updatedAppointment),
          },
        };
        return callback(tx);
      });

      const result = await cancelAppointment(
        mockAppointmentId,
        studentUserId,
        "STUDENT"
      );

      expect(result.success).toBe(true);
      expect(result.appointment.cancelled_by).toBe("STUDENT");
    });

    it("should include cancellation reason when provided", async () => {
      const appointment = {
        id: mockAppointmentId,
        status: "PLANNED",
        start: addHours(new Date(), 48),
        price: mockDecimal(100),
        instructor: {
          user: { id: mockUserId },
          branches: [{
            cancellation_window_hours: 24,
            late_cancellation_fee_percent: 100,
          }],
        },
        student: { user: { id: "student-user" }, benefactors: [] },
      };

      const reason = "Weather conditions too dangerous";
      const updatedAppointment = {
        ...appointment,
        status: "CANCELLED",
        cancellation_reason: reason,
      };

      let capturedUpdateData: any;
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          trainingAppointment: {
            findUnique: jest.fn().mockResolvedValue(appointment),
            update: jest.fn().mockImplementation((args: any) => {
              capturedUpdateData = args.data;
              return updatedAppointment;
            }),
          },
        };
        return callback(tx);
      });

      await cancelAppointment(mockAppointmentId, mockUserId, "INSTRUCTOR", reason);

      expect(capturedUpdateData.cancellation_reason).toBe(reason);
    });
  });
});
