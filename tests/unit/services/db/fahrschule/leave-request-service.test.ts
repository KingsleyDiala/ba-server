import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// ============================================================================
// Mocks (must be declared before dynamic imports)
// ============================================================================

// Mock logger
jest.unstable_mockModule("@/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock service translation helper
jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
  __esModule: true,
  createServiceMessages: jest.fn(() => ({
    validation: {
      notFound: (entity: string) => `${entity} not found`,
    },
    custom: (key: string) => key,
  })),

  serviceMessages: {} as any,
}));

// Mock notification helpers (no-ops)
jest.unstable_mockModule("@/services/leave-notification-helper.js", () => ({
  __esModule: true,
  createNewLeaveRequestNotifications: jest.fn().mockResolvedValue(undefined),
  createLeaveApprovedNotification: jest.fn().mockResolvedValue(undefined),
  createLeaveRejectedNotification: jest.fn().mockResolvedValue(undefined),
  createLeaveCancelledNotifications: jest.fn().mockResolvedValue(undefined),
}));

// Mock company settings
jest.unstable_mockModule("@/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: jest.fn().mockResolvedValue({
    leave_types_requiring_approval: JSON.stringify(["VACATION", "PERSONAL_DAY"]),
    annual_vacation_days: 30,
  }),
}));

// Mock prisma with transaction support
const mockTx = {
  leaveRequest: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
    count: jest.fn(),
  },
  availabilityOverride: {
    findFirst: jest.fn(),
    create: jest.fn(),
  },
  drivingInstructor: {
    findUnique: jest.fn(),
  },
  account: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
  },
  trainingAppointment: {
    findMany: jest.fn(),
  },
};

const mockPrisma = {
  $transaction: jest.fn((fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)),
  leaveRequest: mockTx.leaveRequest,
};

jest.unstable_mockModule("@/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// ============================================================================
// Test Suite
// ============================================================================

describe("Leave Request Service", () => {
  // Service function references
  let updateLeaveRequest: typeof import("../../../../../src/services/db/fahrschule/leaveRequest.js").updateLeaveRequest;
  let deleteLeaveRequest: typeof import("../../../../../src/services/db/fahrschule/leaveRequest.js").deleteLeaveRequest;
  let approveLeaveRequest: typeof import("../../../../../src/services/db/fahrschule/leaveRequest.js").approveLeaveRequest;

  beforeAll(async () => {
    const module = await import(
      "../../../../../src/services/db/fahrschule/leaveRequest.js"
    );
    updateLeaveRequest = module.updateLeaveRequest;
    deleteLeaveRequest = module.deleteLeaveRequest;
    approveLeaveRequest = module.approveLeaveRequest;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Re-setup the $transaction mock after clearAllMocks
    mockPrisma.$transaction.mockImplementation(
      (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
  });

  // ============================================================================
  // Shared test data helpers
  // ============================================================================

  const INSTRUCTOR_ID = "instructor-001";
  const REQUEST_ID = "leave-req-001";
  const REVIEWER_ID = "reviewer-001";

  // 2030-03-04 is Monday, 2030-03-08 is Friday => 5 business days
  const futureStart = new Date("2030-03-04");
  const futureEnd = new Date("2030-03-08");

  function makePendingRequest(overrides: Record<string, unknown> = {}) {
    return {
      id: REQUEST_ID,
      instructor_id: INSTRUCTOR_ID,
      leave_type: "VACATION",
      start_date: futureStart,
      end_date: futureEnd,
      total_days: 5,
      notes: null,
      status: "PENDING",
      reviewer_id: null,
      reviewer_notes: null,
      responded_at: null,
      deleted_at: null,
      created_at: new Date(),
      updated_at: new Date(),
      ...overrides,
    };
  }

  // ==========================================================================
  // updateLeaveRequest
  // ==========================================================================

  describe("updateLeaveRequest", () => {
    it("should successfully update a PENDING request with new dates and leave type", async () => {
      const existingRequest = makePendingRequest();
      // 2030-04-08 is Monday, 2030-04-12 is Friday => 5 business days
      const newStart = new Date("2030-04-08");
      const newEnd = new Date("2030-04-12");

      // First findFirst: fetch the request
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(existingRequest);
      // Second findFirst: overlap check — no overlap
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(null);
      // drivingInstructor for vacation quota check
      mockTx.drivingInstructor.findUnique.mockResolvedValueOnce({
        annual_vacation_days: 30,
      });
      // calculateLeaveBalance queries: approved requests
      mockTx.leaveRequest.findMany.mockResolvedValueOnce([]);
      // calculateLeaveBalance queries: pending requests
      mockTx.leaveRequest.findMany.mockResolvedValueOnce([
        { total_days: 5 }, // the current request itself
      ]);

      const updatedRecord = {
        ...existingRequest,
        leave_type: "VACATION",
        start_date: newStart,
        end_date: newEnd,
        total_days: 5,
      };
      mockTx.leaveRequest.update.mockResolvedValueOnce(updatedRecord);

      const result = await updateLeaveRequest(
        REQUEST_ID,
        INSTRUCTOR_ID,
        { start_date: newStart, end_date: newEnd },
        "en"
      );

      expect(result).toEqual(updatedRecord);
      expect(mockTx.leaveRequest.findFirst).toHaveBeenCalledTimes(2);
      expect(mockTx.leaveRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: REQUEST_ID },
          data: expect.objectContaining({
            start_date: newStart,
            end_date: newEnd,
          }),
        })
      );
    });

    it("should throw when request is not found", async () => {
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(null);

      await expect(
        updateLeaveRequest(REQUEST_ID, INSTRUCTOR_ID, { notes: "test" }, "en")
      ).rejects.toThrow("LeaveRequest not found");
    });

    it("should throw when request belongs to a different instructor", async () => {
      // The service filters by both id AND instructor_id in the WHERE clause,
      // so a mismatched instructor means findFirst returns null.
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(null);

      await expect(
        updateLeaveRequest(REQUEST_ID, "other-instructor", { notes: "test" }, "en")
      ).rejects.toThrow("LeaveRequest not found");
    });

    it("should throw when request is not PENDING", async () => {
      const approvedRequest = makePendingRequest({ status: "APPROVED" });
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(approvedRequest);

      await expect(
        updateLeaveRequest(REQUEST_ID, INSTRUCTOR_ID, { notes: "update" }, "en")
      ).rejects.toThrow("leaveRequest.only_pending_edit");
    });

    it("should throw when new end_date is before start_date", async () => {
      const existingRequest = makePendingRequest();
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(existingRequest);

      await expect(
        updateLeaveRequest(
          REQUEST_ID,
          INSTRUCTOR_ID,
          {
            start_date: new Date("2030-04-11"),
            end_date: new Date("2030-04-07"), // before start
          },
          "en"
        )
      ).rejects.toThrow("leaveRequest.end_before_start");
    });

    it("should throw when an overlapping APPROVED request exists", async () => {
      const existingRequest = makePendingRequest();
      // First findFirst: fetch the request
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(existingRequest);
      // Second findFirst: overlap check — found an overlapping APPROVED request
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce({
        id: "other-approved-req",
        status: "APPROVED",
        start_date: futureStart,
        end_date: futureEnd,
      });

      await expect(
        updateLeaveRequest(REQUEST_ID, INSTRUCTOR_ID, { notes: "update" }, "en")
      ).rejects.toThrow("leaveRequest.overlapping_request");
    });
  });

  // ==========================================================================
  // deleteLeaveRequest
  // ==========================================================================

  describe("deleteLeaveRequest", () => {
    it("should successfully soft-delete a CANCELLED request", async () => {
      const cancelledRequest = makePendingRequest({ status: "CANCELLED" });
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(cancelledRequest);
      mockTx.leaveRequest.update.mockResolvedValueOnce({
        ...cancelledRequest,
        deleted_at: new Date(),
      });

      await expect(
        deleteLeaveRequest(REQUEST_ID, INSTRUCTOR_ID, "en")
      ).resolves.toBeUndefined();

      expect(mockTx.leaveRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: REQUEST_ID },
          data: { deleted_at: expect.any(Date) },
        })
      );
    });

    it("should throw when request is not found", async () => {
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(null);

      await expect(
        deleteLeaveRequest(REQUEST_ID, INSTRUCTOR_ID, "en")
      ).rejects.toThrow("LeaveRequest not found");
    });

    it("should throw when request is not CANCELLED (e.g., PENDING)", async () => {
      const pendingRequest = makePendingRequest({ status: "PENDING" });
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(pendingRequest);

      await expect(
        deleteLeaveRequest(REQUEST_ID, INSTRUCTOR_ID, "en")
      ).rejects.toThrow("leaveRequest.only_cancelled_delete");
    });

    it("should throw when request is APPROVED (not CANCELLED)", async () => {
      const approvedRequest = makePendingRequest({ status: "APPROVED" });
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(approvedRequest);

      await expect(
        deleteLeaveRequest(REQUEST_ID, INSTRUCTOR_ID, "en")
      ).rejects.toThrow("leaveRequest.only_cancelled_delete");
    });
  });

  // ==========================================================================
  // approveLeaveRequest
  // ==========================================================================

  describe("approveLeaveRequest", () => {
    it("should throw when an overlapping APPROVED request exists at approval time", async () => {
      const pendingRequest = makePendingRequest({
        instructor: {
          id: INSTRUCTOR_ID,
          first_name: "Max",
          last_name: "Mustermann",
          annual_vacation_days: 30,
        },
      });

      // First findFirst: fetch the request (with include)
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(pendingRequest);
      // Second findFirst: overlap check — found overlap
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce({
        id: "already-approved-req",
        status: "APPROVED",
        start_date: futureStart,
        end_date: futureEnd,
      });

      await expect(
        approveLeaveRequest(REQUEST_ID, REVIEWER_ID, "Looks good", "en")
      ).rejects.toThrow("leaveRequest.overlapping_approved");
    });

    it("should approve successfully when no overlap and no conflicts exist", async () => {
      const pendingRequest = makePendingRequest({
        instructor: {
          id: INSTRUCTOR_ID,
          first_name: "Max",
          last_name: "Mustermann",
          annual_vacation_days: 30,
        },
      });

      // First findFirst: fetch the request
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(pendingRequest);
      // Second findFirst: overlap check — no overlap
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(null);
      // Appointment conflict check — no conflicts
      mockTx.trainingAppointment.findMany.mockResolvedValueOnce([]);
      // Vacation quota: drivingInstructor lookup
      mockTx.drivingInstructor.findUnique.mockResolvedValueOnce({
        annual_vacation_days: 30,
      });
      // calculateLeaveBalance: approved requests
      mockTx.leaveRequest.findMany.mockResolvedValueOnce([]);
      // calculateLeaveBalance: pending requests
      mockTx.leaveRequest.findMany.mockResolvedValueOnce([
        { total_days: 5 }, // the request itself
      ]);

      const approvedRecord = {
        ...pendingRequest,
        status: "APPROVED",
        reviewer_id: REVIEWER_ID,
        reviewer_notes: "Approved",
        responded_at: new Date(),
      };
      mockTx.leaveRequest.update.mockResolvedValueOnce(approvedRecord);

      // Override creation — for each business day: findFirst (existing check) + create
      // 2030-03-04 (Mon) to 2030-03-08 (Fri) = 5 business days
      for (let i = 0; i < 5; i++) {
        mockTx.availabilityOverride.findFirst.mockResolvedValueOnce(null);
        mockTx.availabilityOverride.create.mockResolvedValueOnce({});
      }

      // Notification helpers: getAccountDisplayName
      mockTx.account.findUnique.mockResolvedValueOnce({
        email: "admin@example.com",
        User: { first_name: "Admin", last_name: "User" },
      });
      // getInstructorAccountId
      mockTx.account.findFirst.mockResolvedValueOnce({ id: "account-123" });

      const result = await approveLeaveRequest(
        REQUEST_ID,
        REVIEWER_ID,
        "Approved",
        "en"
      );

      expect(result.status).toBe("APPROVED");
      expect(mockTx.leaveRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: REQUEST_ID },
          data: expect.objectContaining({
            status: "APPROVED",
            reviewer_id: REVIEWER_ID,
            reviewer_notes: "Approved",
            responded_at: expect.any(Date),
          }),
        })
      );
      // Verify overrides were created for each business day
      expect(mockTx.availabilityOverride.create).toHaveBeenCalledTimes(5);
    });

    it("should throw when request is not found", async () => {
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(null);

      await expect(
        approveLeaveRequest(REQUEST_ID, REVIEWER_ID, undefined, "en")
      ).rejects.toThrow("LeaveRequest not found");
    });

    it("should throw when request is not PENDING", async () => {
      const approvedRequest = makePendingRequest({
        status: "APPROVED",
        instructor: {
          id: INSTRUCTOR_ID,
          first_name: "Max",
          last_name: "Mustermann",
          annual_vacation_days: 30,
        },
      });
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(approvedRequest);

      await expect(
        approveLeaveRequest(REQUEST_ID, REVIEWER_ID, undefined, "en")
      ).rejects.toThrow("leaveRequest.not_pending");
    });

    it("should throw when there are appointment conflicts during the leave period", async () => {
      const pendingRequest = makePendingRequest({
        leave_type: "SICK_LEAVE", // Non-vacation type to skip quota check
        instructor: {
          id: INSTRUCTOR_ID,
          first_name: "Max",
          last_name: "Mustermann",
          annual_vacation_days: 30,
        },
      });

      // First findFirst: fetch the request
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(pendingRequest);
      // Second findFirst: overlap check — no overlap
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(null);
      // Appointment conflict check — has conflicts
      mockTx.trainingAppointment.findMany.mockResolvedValueOnce([
        {
          id: "appointment-001",
          start: new Date("2030-03-05T10:00:00"),
          end: new Date("2030-03-05T11:30:00"),
          student: { first_name: "Anna", last_name: "Schmidt" },
        },
      ]);

      await expect(
        approveLeaveRequest(REQUEST_ID, REVIEWER_ID, undefined, "en")
      ).rejects.toThrow("leaveRequest.has_conflicts");
    });

    it("should run vacation quota check during approval for VACATION leave type", async () => {
      // The approval quota check adds request.total_days back to remaining_days,
      // so it effectively only fails if annual_vacation_days was reduced after creation.
      // Here we verify the quota check path executes correctly without throwing.
      const pendingRequest = makePendingRequest({
        leave_type: "VACATION",
        total_days: 5,
        instructor: {
          id: INSTRUCTOR_ID,
          first_name: "Max",
          last_name: "Mustermann",
          annual_vacation_days: 30,
        },
      });

      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(pendingRequest);
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(null); // no overlap
      mockTx.trainingAppointment.findMany.mockResolvedValueOnce([]); // no conflicts

      // Quota check: instructor lookup
      mockTx.drivingInstructor.findUnique.mockResolvedValueOnce({
        annual_vacation_days: 30,
      });
      // calculateLeaveBalance: approved requests (20 days used)
      mockTx.leaveRequest.findMany.mockResolvedValueOnce([
        { total_days: 20 },
      ]);
      // calculateLeaveBalance: pending requests (5 days = this request)
      mockTx.leaveRequest.findMany.mockResolvedValueOnce([
        { total_days: 5 },
      ]);

      const approvedRecord = {
        ...pendingRequest,
        status: "APPROVED",
        reviewer_id: REVIEWER_ID,
      };
      mockTx.leaveRequest.update.mockResolvedValueOnce(approvedRecord);

      // Override creation for 5 business days
      for (let i = 0; i < 5; i++) {
        mockTx.availabilityOverride.findFirst.mockResolvedValueOnce(null);
        mockTx.availabilityOverride.create.mockResolvedValueOnce({});
      }

      // Notifications
      mockTx.account.findUnique.mockResolvedValueOnce({
        email: "admin@example.com",
        User: { first_name: "Admin", last_name: "User" },
      });
      mockTx.account.findFirst.mockResolvedValueOnce({ id: "account-123" });

      const result = await approveLeaveRequest(REQUEST_ID, REVIEWER_ID, undefined, "en");

      expect(result.status).toBe("APPROVED");
      // Verify drivingInstructor was queried for quota check
      expect(mockTx.drivingInstructor.findUnique).toHaveBeenCalledWith({
        where: { id: INSTRUCTOR_ID },
        select: { annual_vacation_days: true },
      });
    });

    it("should create availability overrides only for business days (skip weekends)", async () => {
      // 2030-03-14 is Thursday, 2030-03-18 is Monday => Thu, Fri, (Sat, Sun), Mon = 3 business days
      const thursdayStart = new Date("2030-03-14");
      const mondayEnd = new Date("2030-03-18");

      const pendingRequest = makePendingRequest({
        leave_type: "SICK_LEAVE", // Non-vacation so we skip quota check
        start_date: thursdayStart,
        end_date: mondayEnd,
        total_days: 3,
        instructor: {
          id: INSTRUCTOR_ID,
          first_name: "Max",
          last_name: "Mustermann",
          annual_vacation_days: 30,
        },
      });

      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(pendingRequest);
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(null); // no overlap
      mockTx.trainingAppointment.findMany.mockResolvedValueOnce([]); // no conflicts

      const approvedRecord = {
        ...pendingRequest,
        status: "APPROVED",
        reviewer_id: REVIEWER_ID,
      };
      mockTx.leaveRequest.update.mockResolvedValueOnce(approvedRecord);

      // 3 business days: Thu, Fri, Mon — each needs findFirst + create
      for (let i = 0; i < 3; i++) {
        mockTx.availabilityOverride.findFirst.mockResolvedValueOnce(null);
        mockTx.availabilityOverride.create.mockResolvedValueOnce({});
      }

      // Notification helpers
      mockTx.account.findUnique.mockResolvedValueOnce({
        email: "admin@example.com",
        User: { first_name: "Admin", last_name: "User" },
      });
      mockTx.account.findFirst.mockResolvedValueOnce({ id: "account-123" });

      await approveLeaveRequest(REQUEST_ID, REVIEWER_ID, undefined, "en");

      // Only 3 overrides created (Sat/Sun skipped)
      expect(mockTx.availabilityOverride.create).toHaveBeenCalledTimes(3);
    });

    it("should skip creating override if one already exists for that day", async () => {
      const pendingRequest = makePendingRequest({
        leave_type: "SICK_LEAVE",
        start_date: futureStart,
        end_date: futureEnd,
        total_days: 5,
        instructor: {
          id: INSTRUCTOR_ID,
          first_name: "Max",
          last_name: "Mustermann",
          annual_vacation_days: 30,
        },
      });

      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(pendingRequest);
      mockTx.leaveRequest.findFirst.mockResolvedValueOnce(null); // no overlap
      mockTx.trainingAppointment.findMany.mockResolvedValueOnce([]); // no conflicts

      mockTx.leaveRequest.update.mockResolvedValueOnce({
        ...pendingRequest,
        status: "APPROVED",
      });

      // 5 business days: 2 already have overrides, 3 do not
      mockTx.availabilityOverride.findFirst
        .mockResolvedValueOnce({ id: "existing-1" }) // Day 1: already exists
        .mockResolvedValueOnce(null) // Day 2: no existing
        .mockResolvedValueOnce({ id: "existing-3" }) // Day 3: already exists
        .mockResolvedValueOnce(null) // Day 4: no existing
        .mockResolvedValueOnce(null); // Day 5: no existing
      mockTx.availabilityOverride.create.mockResolvedValue({});

      // Notifications
      mockTx.account.findUnique.mockResolvedValueOnce({
        email: "admin@example.com",
        User: { first_name: "Admin", last_name: "User" },
      });
      mockTx.account.findFirst.mockResolvedValueOnce({ id: "account-123" });

      await approveLeaveRequest(REQUEST_ID, REVIEWER_ID, undefined, "en");

      // Only 3 new overrides created (2 days already had them)
      expect(mockTx.availabilityOverride.create).toHaveBeenCalledTimes(3);
    });
  });
});
