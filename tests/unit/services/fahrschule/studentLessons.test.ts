import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingAppointment: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    cancellationRequest: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    bookingRequest: {
      update: jest.fn(),
    },
    invoice_line_items: {
      findFirst: jest.fn(),
    },
    lessonRating: {
      findUnique: jest.fn(),
    },
  },
}));

describe("StudentLessons Service", () => {
  let studentLessonsService: typeof import("../../../../src/services/db/fahrschule/studentLessons.js");
  let prisma: any;

  const mockAppointment = {
    id: "appointment-1",
    type: "NORMAL",
    status: "PLANNED",
    start: new Date(Date.now() + 48 * 60 * 60 * 1000), // 48 hours from now
    end: new Date(Date.now() + 48 * 60 * 60 * 1000 + 45 * 60 * 1000),
    student_id: "student-1",
    instructor_id: "instructor-1",
    price: 50,
    notes: null,
    instructor: {
      id: "instructor-1",
      first_name: "John",
      last_name: "Doe",
      email: "john@example.com",
      telephone: "123456789",
    },
    class: {
      id: "class-1",
      name: "B",
    },
    vehicle: {
      id: "vehicle-1",
      name: "VW Golf",
      license_plate: "AB-123",
    },
    booking_request: {
      id: "request-1",
      status: "APPROVED",
      pickup_location: "Main Street 1",
    },
    cancellation_requests: [],
  };

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    studentLessonsService = await import(
      "../../../../src/services/db/fahrschule/studentLessons.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ============= getStudentLessons Tests =============

  describe("getStudentLessons", () => {
    it("should return paginated student lessons with counts", async () => {
      const mockAppointments = [mockAppointment];

      prisma.trainingAppointment.findMany.mockResolvedValue(mockAppointments);
      prisma.trainingAppointment.count
        .mockResolvedValueOnce(1) // total
        .mockResolvedValueOnce(1) // upcoming
        .mockResolvedValueOnce(0); // past

      const result = await studentLessonsService.getStudentLessons(
        "student-1",
        { status: "upcoming" },
        { page: 1, limit: 10 }
      );

      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.upcoming_count).toBe(1);
      expect(result.past_count).toBe(0);
    });

    it("should filter by upcoming status", async () => {
      prisma.trainingAppointment.findMany.mockResolvedValue([]);
      prisma.trainingAppointment.count.mockResolvedValue(0);

      await studentLessonsService.getStudentLessons("student-1", { status: "upcoming" });

      expect(prisma.trainingAppointment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student-1",
            start: { gte: expect.any(Date) },
          }),
        })
      );
    });

    it("should filter by past status", async () => {
      prisma.trainingAppointment.findMany.mockResolvedValue([]);
      prisma.trainingAppointment.count.mockResolvedValue(0);

      await studentLessonsService.getStudentLessons("student-1", { status: "past" });

      expect(prisma.trainingAppointment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student-1",
            end: { lt: expect.any(Date) },
          }),
          orderBy: { start: "desc" },
        })
      );
    });

    it("should calculate can_cancel_free correctly for 24h+ lessons", async () => {
      const futureAppointment = {
        ...mockAppointment,
        start: new Date(Date.now() + 48 * 60 * 60 * 1000), // 48 hours
      };

      prisma.trainingAppointment.findMany.mockResolvedValue([futureAppointment]);
      prisma.trainingAppointment.count.mockResolvedValue(1);

      const result = await studentLessonsService.getStudentLessons("student-1");

      expect(result.data[0].can_cancel_free).toBe(true);
    });

    it("should calculate can_cancel_free correctly for <24h lessons", async () => {
      const soonAppointment = {
        ...mockAppointment,
        start: new Date(Date.now() + 12 * 60 * 60 * 1000), // 12 hours
        end: new Date(Date.now() + 12 * 60 * 60 * 1000 + 45 * 60 * 1000),
      };

      prisma.trainingAppointment.findMany.mockResolvedValue([soonAppointment]);
      prisma.trainingAppointment.count.mockResolvedValue(1);

      const result = await studentLessonsService.getStudentLessons("student-1");

      expect(result.data[0].can_cancel_free).toBe(false);
    });

    it("should include pending cancellation request info", async () => {
      const appointmentWithCancellation = {
        ...mockAppointment,
        cancellation_requests: [
          {
            id: "cancel-1",
            status: "PENDING",
            created_at: new Date(),
          },
        ],
      };

      prisma.trainingAppointment.findMany.mockResolvedValue([appointmentWithCancellation]);
      prisma.trainingAppointment.count.mockResolvedValue(1);

      const result = await studentLessonsService.getStudentLessons("student-1");

      expect(result.data[0].cancellation_request).toBeDefined();
      expect(result.data[0].cancellation_request?.id).toBe("cancel-1");
    });
  });

  // ============= getStudentLessonById Tests =============

  describe("getStudentLessonById", () => {
    it("should return a single lesson by ID", async () => {
      prisma.trainingAppointment.findFirst.mockResolvedValue(mockAppointment);
      prisma.invoice_line_items.findFirst.mockResolvedValue(null);
      prisma.lessonRating.findUnique.mockResolvedValue(null);

      const result = await studentLessonsService.getStudentLessonById("appointment-1", "student-1");

      expect(result).toBeDefined();
      expect(result?.id).toBe("appointment-1");
    });

    it("should return null if lesson not found", async () => {
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);

      const result = await studentLessonsService.getStudentLessonById(
        "nonexistent",
        "student-1"
      );

      expect(result).toBeNull();
    });

    it("should return null if lesson belongs to different student", async () => {
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);

      const result = await studentLessonsService.getStudentLessonById(
        "appointment-1",
        "different-student"
      );

      expect(result).toBeNull();
    });
  });

  // ============= requestCancellation Tests =============

  describe("requestCancellation", () => {
    it("should auto-cancel for 24h+ notice", async () => {
      const futureAppointment = {
        ...mockAppointment,
        start: new Date(Date.now() + 48 * 60 * 60 * 1000),
        booking_request: { id: "request-1" },
      };

      prisma.trainingAppointment.findFirst.mockResolvedValue(futureAppointment);
      prisma.cancellationRequest.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.update.mockResolvedValue({ ...futureAppointment, status: "CANCELLED" });
      prisma.bookingRequest.update.mockResolvedValue({});

      const result = await studentLessonsService.requestCancellation({
        appointment_id: "appointment-1",
        student_id: "student-1",
        reason: "Personal reasons",
      });

      expect(result.auto_cancelled).toBe(true);
      expect(result.success).toBe(true);
      expect(prisma.trainingAppointment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: "CANCELLED" }),
        })
      );
    });

    it("should create cancellation request for <24h notice", async () => {
      const soonAppointment = {
        ...mockAppointment,
        start: new Date(Date.now() + 12 * 60 * 60 * 1000), // 12 hours
        end: new Date(Date.now() + 12 * 60 * 60 * 1000 + 45 * 60 * 1000),
      };

      prisma.trainingAppointment.findFirst.mockResolvedValue(soonAppointment);
      prisma.cancellationRequest.findFirst.mockResolvedValue(null);
      prisma.cancellationRequest.create.mockResolvedValue({ id: "cancel-request-1" });

      const result = await studentLessonsService.requestCancellation({
        appointment_id: "appointment-1",
        student_id: "student-1",
        reason: "Emergency",
      });

      expect(result.auto_cancelled).toBe(false);
      expect(result.cancellation_request_id).toBe("cancel-request-1");
      expect(prisma.cancellationRequest.create).toHaveBeenCalled();
    });

    it("should throw error if appointment not found", async () => {
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);

      await expect(
        studentLessonsService.requestCancellation({
          appointment_id: "nonexistent",
          student_id: "student-1",
          reason: "Test",
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw error if appointment is in the past", async () => {
      const pastAppointment = {
        ...mockAppointment,
        start: new Date(Date.now() - 48 * 60 * 60 * 1000),
        end: new Date(Date.now() - 47 * 60 * 60 * 1000),
      };

      prisma.trainingAppointment.findFirst.mockResolvedValue(pastAppointment);

      await expect(
        studentLessonsService.requestCancellation({
          appointment_id: "appointment-1",
          student_id: "student-1",
          reason: "Test",
        })
      ).rejects.toThrow(/past appointment/i);
    });

    it("should throw error if appointment already cancelled", async () => {
      const cancelledAppointment = {
        ...mockAppointment,
        status: "CANCELLED",
      };

      prisma.trainingAppointment.findFirst.mockResolvedValue(cancelledAppointment);

      await expect(
        studentLessonsService.requestCancellation({
          appointment_id: "appointment-1",
          student_id: "student-1",
          reason: "Test",
        })
      ).rejects.toThrow(/already cancelled/i);
    });

    it("should throw error if pending cancellation request exists", async () => {
      prisma.trainingAppointment.findFirst.mockResolvedValue(mockAppointment);
      prisma.cancellationRequest.findFirst.mockResolvedValue({ id: "existing-cancel" });

      await expect(
        studentLessonsService.requestCancellation({
          appointment_id: "appointment-1",
          student_id: "student-1",
          reason: "Test",
        })
      ).rejects.toThrow(/already pending/i);
    });
  });

  // ============= getInstructorCancellationRequests Tests =============

  describe("getInstructorCancellationRequests", () => {
    it("should return pending cancellation requests for instructor", async () => {
      const mockRequests = [
        {
          id: "cancel-1",
          status: "PENDING",
          appointment: {
            student: { id: "student-1", first_name: "Jane" },
            class: { id: "class-1", name: "B" },
          },
        },
      ];

      prisma.cancellationRequest.findMany.mockResolvedValue(mockRequests);
      prisma.cancellationRequest.count.mockResolvedValue(1);

      const result = await studentLessonsService.getInstructorCancellationRequests(
        "instructor-1",
        { page: 1, limit: 10 }
      );

      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
    });
  });

  // ============= approveCancellationRequest Tests =============

  describe("approveCancellationRequest", () => {
    it("should approve cancellation and cancel appointment", async () => {
      const mockCancellationRequest = {
        id: "cancel-1",
        appointment_id: "appointment-1",
        status: "PENDING",
        appointment: {
          booking_request: { id: "request-1" },
        },
      };

      prisma.cancellationRequest.findFirst.mockResolvedValue(mockCancellationRequest);
      prisma.cancellationRequest.update.mockResolvedValue({
        ...mockCancellationRequest,
        status: "APPROVED",
      });
      prisma.trainingAppointment.update.mockResolvedValue({});
      prisma.bookingRequest.update.mockResolvedValue({});

      const result = await studentLessonsService.approveCancellationRequest(
        "cancel-1",
        "instructor-1",
        "Approved due to emergency"
      );

      expect(result).toBe(true);
      expect(prisma.cancellationRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: "APPROVED" }),
        })
      );
      expect(prisma.trainingAppointment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: "CANCELLED" }),
        })
      );
    });

    it("should return false if cancellation request not found", async () => {
      prisma.cancellationRequest.findFirst.mockResolvedValue(null);

      const result = await studentLessonsService.approveCancellationRequest(
        "nonexistent",
        "instructor-1"
      );

      expect(result).toBe(false);
    });
  });

  // ============= rejectCancellationRequest Tests =============

  describe("rejectCancellationRequest", () => {
    it("should reject cancellation request", async () => {
      const mockCancellationRequest = {
        id: "cancel-1",
        status: "PENDING",
      };

      prisma.cancellationRequest.findFirst.mockResolvedValue(mockCancellationRequest);
      prisma.cancellationRequest.update.mockResolvedValue({
        ...mockCancellationRequest,
        status: "REJECTED",
      });

      const result = await studentLessonsService.rejectCancellationRequest(
        "cancel-1",
        "instructor-1",
        "Cannot cancel at this time"
      );

      expect(result).toBe(true);
      expect(prisma.cancellationRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "REJECTED",
            instructor_response: "Cannot cancel at this time",
          }),
        })
      );
    });

    it("should return false if cancellation request not found", async () => {
      prisma.cancellationRequest.findFirst.mockResolvedValue(null);

      const result = await studentLessonsService.rejectCancellationRequest(
        "nonexistent",
        "instructor-1"
      );

      expect(result).toBe(false);
    });
  });
});
