import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

/**
 * Helper to create a mock Decimal-like object for tests
 * Mimics Prisma.Decimal behavior for greaterThan and toNumber
 */
function mockDecimal(value: number) {
  return {
    toNumber: () => value,
    toString: () => value.toString(),
    greaterThan: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return value > otherValue;
    },
    lessThan: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return value < otherValue;
    },
    equals: (other: number | { toNumber: () => number }) => {
      const otherValue = typeof other === "number" ? other : other.toNumber();
      return value === otherValue;
    },
  };
}

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    bookingRequest: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
    },
    trainingAppointment: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    instructorBookingSettings: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    drivingInstructor: {
      findFirst: jest.fn(),
    },
    vehicle: {
      findMany: jest.fn(),
    },
    trainingHours: {
      findFirst: jest.fn(),
    },
  },
}));

// Mock the instructorBookingSettings module
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/instructorBookingSettings.js",
  () => ({
    __esModule: true,
    getOrCreateSettings: jest.fn(),
  })
);

// Mock the training-appointment utils to avoid Prisma.Decimal issues
jest.unstable_mockModule(
  "../../../../src/services/utils/training-appointment/index.js",
  () => ({
    __esModule: true,
    chargeStudentOrBenefactorOnCreate: jest.fn().mockResolvedValue({
      payer_student_id: "student-1",
      payer_benefactor_id: null,
    }),
  })
);

describe("BookingRequest Service", () => {
  let bookingRequestService: typeof import("../../../../src/services/db/fahrschule/bookingRequest.js");
  let prisma: any;
  let getOrCreateSettings: jest.Mock<any>;

  const mockSettings = {
    id: "settings-1",
    instructor_id: "instructor-1",
    auto_approve: false,
    request_expiry_hours: 24,
    booking_window_days: 14,
    min_notice_hours: 2,
  };

  const mockBookingRequestData = {
    student_id: "student-1",
    instructor_id: "instructor-1",
    class_id: "class-1",
    lesson_type: "NORMAL",
    requested_start: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
    requested_end: new Date(Date.now() + 24 * 60 * 60 * 1000 + 45 * 60 * 1000), // Tomorrow + 45min
    price: mockDecimal(50),
  };

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const settingsModule = await import(
      "../../../../src/services/db/fahrschule/instructorBookingSettings.js"
    );
    getOrCreateSettings = settingsModule.getOrCreateSettings as jest.Mock<any>;
    bookingRequestService = await import(
      "../../../../src/services/db/fahrschule/bookingRequest.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    getOrCreateSettings.mockResolvedValue(mockSettings);
    // Default mock for trainingHours - returns null (will use fallback calculation)
    prisma.trainingHours.findFirst.mockResolvedValue(null);
  });

  // ============= createBookingRequest Tests =============

  describe("createBookingRequest", () => {
    it("should create a booking request successfully", async () => {
      const createdRequest = {
        id: "request-1",
        ...mockBookingRequestData,
        status: "PENDING",
        expires_at: expect.any(Date),
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.bookingRequest.create.mockResolvedValue(createdRequest);

      const result = await bookingRequestService.createBookingRequest(mockBookingRequestData);

      expect(result).toEqual(createdRequest);
      expect(prisma.bookingRequest.create).toHaveBeenCalled();
      expect(getOrCreateSettings).toHaveBeenCalledWith(
        mockBookingRequestData.instructor_id,
        expect.anything()
      );
    });

    it("should throw error if booking is outside booking window", async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 30); // 30 days ahead

      const invalidData = {
        ...mockBookingRequestData,
        requested_start: futureDate,
        requested_end: new Date(futureDate.getTime() + 45 * 60 * 1000),
      };

      await expect(bookingRequestService.createBookingRequest(invalidData)).rejects.toThrow(
        /booking window/i
      );
    });

    it("should throw error if booking does not meet minimum notice", async () => {
      const soonDate = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes from now

      const invalidData = {
        ...mockBookingRequestData,
        requested_start: soonDate,
        requested_end: new Date(soonDate.getTime() + 45 * 60 * 1000),
      };

      await expect(bookingRequestService.createBookingRequest(invalidData)).rejects.toThrow(
        /minimum notice/i
      );
    });

    it("should throw error if pending request exists for same time slot", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue({ id: "existing-request" });

      await expect(
        bookingRequestService.createBookingRequest(mockBookingRequestData)
      ).rejects.toThrow(/pending booking request already exists/i);
    });

    it("should throw error if appointment exists for the time slot", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findFirst.mockResolvedValue({ id: "existing-appointment" });

      await expect(
        bookingRequestService.createBookingRequest(mockBookingRequestData)
      ).rejects.toThrow(/appointment already exists/i);
    });

    it("should auto-approve when instructor settings have auto_approve enabled", async () => {
      getOrCreateSettings.mockResolvedValue({ ...mockSettings, auto_approve: true });

      // Use THEORY lesson type which doesn't require vehicle
      const theoryBookingData = {
        ...mockBookingRequestData,
        lesson_type: "THEORY",
      };

      const pendingRequest = {
        id: "request-1",
        ...theoryBookingData,
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      const approvedRequest = {
        ...pendingRequest,
        status: "APPROVED",
      };

      prisma.bookingRequest.findFirst
        .mockResolvedValueOnce(null) // No existing pending
        .mockResolvedValueOnce(pendingRequest); // For approval
      prisma.trainingAppointment.findFirst.mockResolvedValue(null);
      prisma.trainingAppointment.findMany.mockResolvedValue([]); // No conflicts
      prisma.bookingRequest.create.mockResolvedValue(pendingRequest);
      prisma.trainingAppointment.create.mockResolvedValue({ id: "appointment-1" });
      prisma.bookingRequest.update.mockResolvedValue(approvedRequest);

      const result = await bookingRequestService.createBookingRequest(theoryBookingData);

      expect(result.status).toBe("APPROVED");
    });
  });

  // ============= getBookingRequests Tests =============

  describe("getBookingRequests", () => {
    it("should return paginated booking requests", async () => {
      const mockRequests = [
        { id: "request-1", status: "PENDING" },
        { id: "request-2", status: "APPROVED" },
      ];

      prisma.bookingRequest.findMany.mockResolvedValue(mockRequests);
      prisma.bookingRequest.count.mockResolvedValue(2);

      const result = await bookingRequestService.getBookingRequests(
        { instructor_id: "instructor-1" },
        { page: 1, limit: 10 }
      );

      expect(result.data).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it("should filter by status", async () => {
      prisma.bookingRequest.findMany.mockResolvedValue([]);
      prisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getBookingRequests({ status: "PENDING" });

      expect(prisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PENDING",
          }),
        })
      );
    });

    it("should filter by multiple statuses", async () => {
      prisma.bookingRequest.findMany.mockResolvedValue([]);
      prisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getBookingRequests({ status: ["PENDING", "APPROVED"] });

      expect(prisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: { in: ["PENDING", "APPROVED"] },
          }),
        })
      );
    });

    it("should default to STUDENT-initiated requests only", async () => {
      prisma.bookingRequest.findMany.mockResolvedValue([]);
      prisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getBookingRequests({ instructor_id: "instructor-1" });

      expect(prisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            initiated_by: "STUDENT",
          }),
        })
      );
    });

    it("should filter by initiated_by when explicitly provided", async () => {
      prisma.bookingRequest.findMany.mockResolvedValue([]);
      prisma.bookingRequest.count.mockResolvedValue(0);

      await bookingRequestService.getBookingRequests({
        instructor_id: "instructor-1",
        initiated_by: "INSTRUCTOR",
      });

      expect(prisma.bookingRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            initiated_by: "INSTRUCTOR",
          }),
        })
      );
    });

    it("should separate student booking requests from instructor lesson offers", async () => {
      const studentRequest = {
        id: "request-1",
        status: "PENDING",
        initiated_by: "STUDENT",
        student_id: "student-1",
        instructor_id: "instructor-1",
      };

      const instructorOffer = {
        id: "request-2",
        status: "PENDING",
        initiated_by: "INSTRUCTOR",
        student_id: "student-1",
        instructor_id: "instructor-1",
      };

      // When filtering for STUDENT-initiated (booking requests)
      prisma.bookingRequest.findMany.mockResolvedValueOnce([studentRequest]);
      prisma.bookingRequest.count.mockResolvedValueOnce(1);

      const studentRequests = await bookingRequestService.getBookingRequests({
        instructor_id: "instructor-1",
        initiated_by: "STUDENT",
      });

      expect(studentRequests.data).toHaveLength(1);
      expect(studentRequests.data[0].initiated_by).toBe("STUDENT");

      // When filtering for INSTRUCTOR-initiated (lesson offers)
      prisma.bookingRequest.findMany.mockResolvedValueOnce([instructorOffer]);
      prisma.bookingRequest.count.mockResolvedValueOnce(1);

      const instructorOffers = await bookingRequestService.getBookingRequests({
        student_id: "student-1",
        initiated_by: "INSTRUCTOR",
      });

      expect(instructorOffers.data).toHaveLength(1);
      expect(instructorOffers.data[0].initiated_by).toBe("INSTRUCTOR");
    });
  });

  // ============= cancelBookingRequest Tests =============

  describe("cancelBookingRequest", () => {
    it("should cancel a pending booking request", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        status: "PENDING",
      };

      const cancelledRequest = {
        ...pendingRequest,
        status: "CANCELLED",
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.bookingRequest.update.mockResolvedValue(cancelledRequest);

      const result = await bookingRequestService.cancelBookingRequest("request-1", "student-1");

      expect(result?.status).toBe("CANCELLED");
    });

    it("should return null if request not found or not pending", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      const result = await bookingRequestService.cancelBookingRequest("request-1", "student-1");

      expect(result).toBeNull();
    });
  });

  // ============= approveBookingRequest Tests =============

  describe("approveBookingRequest", () => {
    beforeEach(() => {
      // Mock no conflicts by default
      prisma.trainingAppointment.findMany.mockResolvedValue([]);
      prisma.drivingInstructor.findFirst.mockResolvedValue({ id: "instructor-1" });
    });

    it("should approve a THEORY lesson without vehicle", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "THEORY", // THEORY doesn't require vehicle
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      const createdAppointment = { id: "appointment-1" };
      const approvedRequest = { ...pendingRequest, status: "APPROVED" };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.trainingAppointment.create.mockResolvedValue(createdAppointment);
      prisma.bookingRequest.update.mockResolvedValue(approvedRequest);

      const result = await bookingRequestService.approveBookingRequest(
        "request-1",
        "instructor-1",
        {}
      );

      expect(result.status).toBe("APPROVED");
      expect(prisma.trainingAppointment.create).toHaveBeenCalled();
    });

    it("should throw error for NORMAL lesson without vehicle", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "NORMAL", // NORMAL requires vehicle
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);

      await expect(
        bookingRequestService.approveBookingRequest("request-1", "instructor-1", {})
      ).rejects.toThrow(/Fahrzeug.*erforderlich/i);
    });

    it("should throw error if vehicle does not belong to instructor", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "NORMAL",
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.drivingInstructor.findFirst.mockResolvedValue(null); // Vehicle not owned

      await expect(
        bookingRequestService.approveBookingRequest("request-1", "instructor-1", {
          vehicle_id: "vehicle-1",
        })
      ).rejects.toThrow(/gehört nicht zu Ihnen/i);
    });

    it("should throw error if vehicle is already booked", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "NORMAL",
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.drivingInstructor.findFirst.mockResolvedValue({ id: "instructor-1" });
      // First call is for instructor conflict check (via checkAppointmentConflicts)
      // Second call is for vehicle availability check
      prisma.trainingAppointment.findFirst.mockResolvedValue({ id: "existing-appointment" });

      await expect(
        bookingRequestService.approveBookingRequest("request-1", "instructor-1", {
          vehicle_id: "vehicle-1",
        })
      ).rejects.toThrow(/bereits gebucht/i);
    });

    it("should throw error if there is a scheduling conflict", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "NORMAL",
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.drivingInstructor.findFirst.mockResolvedValue({ id: "instructor-1" });
      prisma.trainingAppointment.findFirst.mockResolvedValue(null); // No vehicle conflict

      // Return a conflicting appointment for checkAppointmentConflicts
      prisma.trainingAppointment.findMany.mockResolvedValue([
        {
          id: "existing-appointment",
          start: new Date(),
          end: new Date(),
          student: { first_name: "Anna", last_name: "Schmidt" },
        },
      ]);

      await expect(
        bookingRequestService.approveBookingRequest("request-1", "instructor-1", {
          vehicle_id: "vehicle-1",
        })
      ).rejects.toThrow(/Terminkonflikt/i);
    });

    it("should throw error if request not found or not pending", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      await expect(
        bookingRequestService.approveBookingRequest("request-1", "instructor-1", {})
      ).rejects.toThrow(/not found or not in pending status/i);
    });

    it("should apply modifications when approving", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "THEORY", // Use THEORY which doesn't require vehicle
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.trainingAppointment.create.mockResolvedValue({ id: "appointment-1" });
      prisma.bookingRequest.update.mockResolvedValue({ ...pendingRequest, status: "APPROVED" });

      const modifications = {
        instructor_notes: "Bring documents",
      };

      await bookingRequestService.approveBookingRequest("request-1", "instructor-1", modifications);

      expect(prisma.trainingAppointment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            instructor_notes: "Bring documents",
          }),
        })
      );
    });

    it("should approve NORMAL lesson with vehicle and create appointment", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "NORMAL",
        requested_start: new Date(),
        requested_end: new Date(),
        price: mockDecimal(50),
        status: "PENDING",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        class: { id: "class-1" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.drivingInstructor.findFirst.mockResolvedValue({ id: "instructor-1" });
      prisma.trainingAppointment.findFirst.mockResolvedValue(null); // Vehicle is available
      prisma.trainingAppointment.findMany.mockResolvedValue([]); // No conflicts
      prisma.trainingAppointment.create.mockResolvedValue({ id: "appointment-1" });
      prisma.bookingRequest.update.mockResolvedValue({ ...pendingRequest, status: "APPROVED" });

      const result = await bookingRequestService.approveBookingRequest(
        "request-1",
        "instructor-1",
        { vehicle_id: "vehicle-1" }
      );

      expect(result.status).toBe("APPROVED");
      expect(prisma.trainingAppointment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            vehicle_id: "vehicle-1",
          }),
        })
      );
    });
  });

  // ============= rejectBookingRequest Tests =============

  describe("rejectBookingRequest", () => {
    it("should reject a booking request with enum reason", async () => {
      const pendingRequest = {
        id: "request-1",
        instructor_id: "instructor-1",
        student_id: "student-1",
        status: "PENDING",
        instructor: { first_name: "Max", last_name: "Mustermann" },
      };

      const rejectedRequest = {
        ...pendingRequest,
        status: "REJECTED",
        rejection_reason_enum: "NOT_AVAILABLE",
        rejection_reason: null,
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.bookingRequest.update.mockResolvedValue(rejectedRequest);

      const result = await bookingRequestService.rejectBookingRequest("request-1", "instructor-1", {
        rejection_reason_enum: "NOT_AVAILABLE",
      });

      expect(result?.status).toBe("REJECTED");
      expect(result?.rejection_reason_enum).toBe("NOT_AVAILABLE");
    });

    it("should reject with custom reason when enum is OTHER", async () => {
      const pendingRequest = {
        id: "request-1",
        instructor_id: "instructor-1",
        student_id: "student-1",
        status: "PENDING",
        instructor: { first_name: "Max", last_name: "Mustermann" },
      };

      const rejectedRequest = {
        ...pendingRequest,
        status: "REJECTED",
        rejection_reason_enum: "OTHER",
        rejection_reason: "I have a personal appointment at this time",
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.bookingRequest.update.mockResolvedValue(rejectedRequest);

      const result = await bookingRequestService.rejectBookingRequest("request-1", "instructor-1", {
        rejection_reason_enum: "OTHER",
        rejection_reason: "I have a personal appointment at this time",
      });

      expect(result?.status).toBe("REJECTED");
      expect(result?.rejection_reason_enum).toBe("OTHER");
      expect(result?.rejection_reason).toBe("I have a personal appointment at this time");
    });

    it("should throw error when OTHER is selected without custom reason", async () => {
      const pendingRequest = {
        id: "request-1",
        instructor_id: "instructor-1",
        student_id: "student-1",
        status: "PENDING",
        instructor: { first_name: "Max", last_name: "Mustermann" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);

      await expect(
        bookingRequestService.rejectBookingRequest("request-1", "instructor-1", {
          rejection_reason_enum: "OTHER",
          rejection_reason: "",
        })
      ).rejects.toThrow(/individueller Grund/i);
    });

    it("should return null if request not found", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      const result = await bookingRequestService.rejectBookingRequest("request-1", "instructor-1", {
        rejection_reason_enum: "NOT_AVAILABLE",
      });

      expect(result).toBeNull();
    });
  });

  // ============= expirePendingRequests Tests =============

  describe("expirePendingRequests", () => {
    it("should expire pending requests past their expiry time", async () => {
      prisma.bookingRequest.updateMany.mockResolvedValue({ count: 5 });

      const result = await bookingRequestService.expirePendingRequests();

      expect(result).toBe(5);
      expect(prisma.bookingRequest.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PENDING",
            expires_at: { lt: expect.any(Date) },
          }),
          data: expect.objectContaining({
            status: "EXPIRED",
          }),
        })
      );
    });
  });

  // ============= getPendingRequestsCount Tests =============

  describe("getPendingRequestsCount", () => {
    it("should return count of pending requests for instructor", async () => {
      prisma.bookingRequest.count.mockResolvedValue(3);

      const result = await bookingRequestService.getPendingRequestsCount("instructor-1");

      expect(result).toBe(3);
      expect(prisma.bookingRequest.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            instructor_id: "instructor-1",
            status: "PENDING",
          }),
        })
      );
    });

    it("should only count STUDENT-initiated requests (not instructor's own offers)", async () => {
      prisma.bookingRequest.count.mockResolvedValue(2);

      const result = await bookingRequestService.getPendingRequestsCount("instructor-1");

      expect(result).toBe(2);
      expect(prisma.bookingRequest.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            instructor_id: "instructor-1",
            status: "PENDING",
            initiated_by: "STUDENT",
            deleted_at: null,
          }),
        })
      );
    });

    it("should not include instructor lesson offers in the count", async () => {
      // When there are 2 student requests and 3 instructor offers,
      // the count should only return 2
      prisma.bookingRequest.count.mockResolvedValue(2);

      const result = await bookingRequestService.getPendingRequestsCount("instructor-1");

      expect(result).toBe(2);
      // Verify that initiated_by: "STUDENT" is in the query
      expect(prisma.bookingRequest.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            initiated_by: "STUDENT",
          }),
        })
      );
    });
  });
});
