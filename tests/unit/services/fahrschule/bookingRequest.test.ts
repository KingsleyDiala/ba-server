import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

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
    },
    instructorBookingSettings: {
      findUnique: jest.fn(),
      create: jest.fn(),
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
    price: 50,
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

      const pendingRequest = {
        id: "request-1",
        ...mockBookingRequestData,
        status: "PENDING",
        student: { id: "student-1" },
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
      prisma.bookingRequest.create.mockResolvedValue(pendingRequest);
      prisma.trainingAppointment.create.mockResolvedValue({ id: "appointment-1" });
      prisma.bookingRequest.update.mockResolvedValue(approvedRequest);

      const result = await bookingRequestService.createBookingRequest(mockBookingRequestData);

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
    it("should approve a booking request and create appointment", async () => {
      const pendingRequest = {
        id: "request-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        lesson_type: "NORMAL",
        requested_start: new Date(),
        requested_end: new Date(),
        price: 50,
        status: "PENDING",
        student: { id: "student-1" },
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
        lesson_type: "NORMAL",
        requested_start: new Date(),
        requested_end: new Date(),
        price: 50,
        status: "PENDING",
        student: { id: "student-1" },
        class: { id: "class-1" },
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.trainingAppointment.create.mockResolvedValue({ id: "appointment-1" });
      prisma.bookingRequest.update.mockResolvedValue({ ...pendingRequest, status: "APPROVED" });

      const modifications = {
        vehicle_id: "vehicle-1",
        instructor_notes: "Bring documents",
      };

      await bookingRequestService.approveBookingRequest("request-1", "instructor-1", modifications);

      expect(prisma.trainingAppointment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            vehicle_id: "vehicle-1",
            instructor_notes: "Bring documents",
          }),
        })
      );
    });
  });

  // ============= rejectBookingRequest Tests =============

  describe("rejectBookingRequest", () => {
    it("should reject a booking request with reason", async () => {
      const pendingRequest = {
        id: "request-1",
        instructor_id: "instructor-1",
        status: "PENDING",
      };

      const rejectedRequest = {
        ...pendingRequest,
        status: "REJECTED",
        rejection_reason: "Not available",
      };

      prisma.bookingRequest.findFirst.mockResolvedValue(pendingRequest);
      prisma.bookingRequest.update.mockResolvedValue(rejectedRequest);

      const result = await bookingRequestService.rejectBookingRequest(
        "request-1",
        "instructor-1",
        "Not available"
      );

      expect(result?.status).toBe("REJECTED");
      expect(result?.rejection_reason).toBe("Not available");
    });

    it("should return null if request not found", async () => {
      prisma.bookingRequest.findFirst.mockResolvedValue(null);

      const result = await bookingRequestService.rejectBookingRequest(
        "request-1",
        "instructor-1",
        "reason"
      );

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
  });
});
