/**
 * Integration Tests: Student-Instructor Assignment Flow
 *
 * Tests the complete workflow for instructor requests to add students:
 * - Student request creation
 * - Auto-approval for unassigned students
 * - Request approval/rejection by current instructor
 * - Escalation for pending requests (7 days)
 * - Admin approval of escalated requests
 * - Notifications throughout the flow
 */

import { jest, describe, it, expect, beforeAll, beforeEach, afterEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// ============= Mock Setup =============

// Track notifications and state changes
let capturedNotifications: any[] = [];
let capturedPushNotifications: any[] = [];
let capturedStudentUpdates: any[] = [];
let capturedRequestUpdates: any[] = [];

// Mock Prisma client
jest.unstable_mockModule("../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    drivingInstructor: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    studentInstructorRequest: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
    },
    account: {
      findFirst: jest.fn(),
    },
    notification: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

// Mock notification services
jest.unstable_mockModule("../../src/services/push-notification-service.js", () => ({
  __esModule: true,
  sendPushNotification: jest.fn().mockImplementation((accountId: string, notification: any) => {
    capturedPushNotifications.push({ accountId, notification });
    return Promise.resolve();
  }),
  notificationTemplates: {
    getBookingRequestApprovedTemplate: jest.fn().mockReturnValue({ title: "Approved", body: "Approved" }),
    getBookingRequestDeclinedTemplate: jest.fn().mockReturnValue({ title: "Declined", body: "Declined" }),
    getBookingRequestCreatedTemplate: jest.fn().mockReturnValue({ title: "New Request", body: "Request" }),
    getBookingRequestCancelledTemplate: jest.fn().mockReturnValue({ title: "Cancelled", body: "Cancelled" }),
    getNewInstructorAssignedTemplate: jest.fn().mockReturnValue({ title: "New Instructor", body: "Assigned" }),
  },
  fireWebPushIfEnabled: jest.fn().mockResolvedValue(undefined),
}));

jest.unstable_mockModule("../../src/services/notification-service.js", () => ({
  __esModule: true,
  createNotification: jest.fn().mockImplementation((data: any) => {
    capturedNotifications.push(data);
    return Promise.resolve({ id: `notification-${Date.now()}` });
  }),
}));

// ============= Test Suite =============

describe("Student-Instructor Assignment Flow Integration Tests", () => {
  let studentInstructorService: typeof import("../../src/services/db/fahrschule/studentInstructorRequest.js");
  let prisma: any;
  let createNotification: jest.Mock<any>;
  let sendPushNotification: jest.Mock<any>;

  // Common test data
  const mockInstructor1 = {
    id: "instructor-1",
    first_name: "Hans",
    last_name: "Fahrer",
    email: "hans@fahrschule.de",
    training_classes: ["B", "B197"],
    classes: [{ name: "B" }, { name: "B197" }],
    deleted_at: null,
  };

  const mockInstructor2 = {
    id: "instructor-2",
    first_name: "Maria",
    last_name: "Fahrerin",
    email: "maria@fahrschule.de",
    training_classes: ["B", "A"],
    classes: [{ name: "B" }, { name: "A" }],
    deleted_at: null,
  };

  const mockStudentUnassigned = {
    id: "student-unassigned",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    telephone: "+49301234567",
    status: "ACTIVE",
    classes: [{ id: "class-b", name: "B" }],
    driving_instructors: [],
    deleted_at: null,
  };

  const mockStudentAssigned = {
    id: "student-assigned",
    first_name: "Anna",
    last_name: "Schmidt",
    email: "anna@example.com",
    telephone: "+49301234568",
    status: "ACTIVE",
    classes: [{ id: "class-b", name: "B" }],
    driving_instructors: [mockInstructor2],
    deleted_at: null,
  };

  beforeAll(async () => {
    prisma = (await import("../../src/prismaClient.js")).default;

    const notificationModule = await import("../../src/services/notification-service.js");
    createNotification = notificationModule.createNotification as jest.Mock<any>;

    const pushModule = await import("../../src/services/push-notification-service.js");
    sendPushNotification = pushModule.sendPushNotification as jest.Mock<any>;

    studentInstructorService = await import(
      "../../src/services/db/fahrschule/studentInstructorRequest.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    capturedNotifications = [];
    capturedPushNotifications = [];
    capturedStudentUpdates = [];
    capturedRequestUpdates = [];
  });

  // ============= Request Creation Tests =============

  describe("Student Request Creation", () => {
    it("should create a pending request for student with current instructor", async () => {
      prisma.student.findUnique.mockResolvedValue(mockStudentAssigned);
      prisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor1);
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(null);
      prisma.account.findFirst.mockResolvedValue({ id: "account-instructor-2" });

      const createdRequest = {
        id: "request-1",
        student_id: "student-assigned",
        requesting_instructor_id: "instructor-1",
        current_instructor_id: "instructor-2",
        reason: "SCHEDULE_CONFLICT",
        status: "PENDING",
        created_at: new Date(),
      };

      prisma.studentInstructorRequest.create.mockResolvedValue(createdRequest);

      const result = await studentInstructorService.createStudentRequest({
        requesting_instructor_id: "instructor-1",
        student_id: "student-assigned",
        reason: "SCHEDULE_CONFLICT",
      });

      expect(result.status).toBe("PENDING");
      expect(result.current_instructor_id).toBe("instructor-2");

      // Verify notification was sent to current instructor
      expect(createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-instructor-2",
          type: "INSTRUCTOR",
          title: expect.stringContaining("Übernahme"),
        })
      );
    });

    it("should auto-approve request for unassigned student", async () => {
      prisma.student.findUnique.mockResolvedValue(mockStudentUnassigned);
      prisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor1);
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(null);
      prisma.account.findFirst.mockResolvedValue({ id: "account-instructor-1" });

      const pendingRequest = {
        id: "request-1",
        student_id: "student-unassigned",
        requesting_instructor_id: "instructor-1",
        current_instructor_id: null,
        reason: "AVAILABILITY",
        status: "PENDING",
        student: mockStudentUnassigned,
        requesting_instructor: mockInstructor1,
      };

      const approvedRequest = {
        ...pendingRequest,
        status: "APPROVED",
        responded_at: new Date(),
        responded_by: "SYSTEM_AUTO_APPROVE",
      };

      prisma.studentInstructorRequest.create.mockResolvedValue(pendingRequest);
      prisma.studentInstructorRequest.findUnique.mockResolvedValue({
        ...pendingRequest,
        student: mockStudentUnassigned,
        requesting_instructor: mockInstructor1,
      });
      prisma.student.update.mockResolvedValue(mockStudentUnassigned);
      prisma.studentInstructorRequest.update.mockResolvedValue(approvedRequest);

      const result = await studentInstructorService.createStudentRequest({
        requesting_instructor_id: "instructor-1",
        student_id: "student-unassigned",
        reason: "AVAILABILITY",
      });

      expect(result.status).toBe("APPROVED");
      expect(result.responded_by).toBe("SYSTEM_AUTO_APPROVE");

      // Verify student was assigned to instructor
      expect(prisma.student.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "student-unassigned" },
          data: expect.objectContaining({
            driving_instructors: {
              connect: { id: "instructor-1" },
            },
          }),
        })
      );
    });

    it("should throw error if student is inactive", async () => {
      prisma.student.findUnique.mockResolvedValue({
        ...mockStudentUnassigned,
        id: "student-inactive",
        status: "INACTIVE", // Use English enum value
      });

      await expect(
        studentInstructorService.createStudentRequest({
          requesting_instructor_id: "instructor-1",
          student_id: "student-inactive",
          reason: "AVAILABILITY",
        })
      ).rejects.toThrow(/inaktiv|gesperrt/i);
    });

    it("should throw error if student is already assigned to requesting instructor", async () => {
      prisma.student.findUnique.mockResolvedValue({
        ...mockStudentUnassigned,
        driving_instructors: [mockInstructor1],
      });
      prisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor1);

      await expect(
        studentInstructorService.createStudentRequest({
          requesting_instructor_id: "instructor-1",
          student_id: "student-1",
          reason: "AVAILABILITY",
        })
      ).rejects.toThrow(/bereits.*zugewiesen/i);
    });

    it("should throw error if instructor does not teach student classes", async () => {
      const instructorNoClasses = {
        ...mockInstructor1,
        training_classes: ["A", "A1"], // Different classes
        classes: [{ name: "A" }, { name: "A1" }],
      };

      prisma.student.findUnique.mockResolvedValue(mockStudentUnassigned);
      prisma.drivingInstructor.findUnique.mockResolvedValue(instructorNoClasses);

      await expect(
        studentInstructorService.createStudentRequest({
          requesting_instructor_id: "instructor-1",
          student_id: "student-1",
          reason: "AVAILABILITY",
        })
      ).rejects.toThrow(/keine der Klassen/i);
    });

    it("should throw error for duplicate pending request", async () => {
      prisma.student.findUnique.mockResolvedValue(mockStudentAssigned);
      prisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor1);
      prisma.studentInstructorRequest.findFirst.mockResolvedValue({
        id: "existing-request",
        status: "PENDING",
      });

      await expect(
        studentInstructorService.createStudentRequest({
          requesting_instructor_id: "instructor-1",
          student_id: "student-assigned",
          reason: "AVAILABILITY",
        })
      ).rejects.toThrow(/ausstehende Anfrage/i);
    });
  });

  // ============= Request Approval Tests =============

  describe("Request Approval by Current Instructor", () => {
    const mockPendingRequest = {
      id: "request-1",
      student_id: "student-assigned",
      requesting_instructor_id: "instructor-1",
      current_instructor_id: "instructor-2",
      reason: "SCHEDULE_CONFLICT",
      status: "PENDING",
      student: {
        ...mockStudentAssigned,
        driving_instructors: [{ id: "instructor-2" }],
      },
      requesting_instructor: mockInstructor1,
      current_instructor: mockInstructor2,
    };

    it("should approve request and transfer student", async () => {
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(mockPendingRequest);
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const approvedRequest = {
        ...mockPendingRequest,
        status: "APPROVED",
        responded_at: new Date(),
        responded_by: "account-2",
      };

      prisma.student.update.mockImplementation((args: any) => {
        capturedStudentUpdates.push(args);
        return mockStudentAssigned;
      });
      prisma.studentInstructorRequest.update.mockResolvedValue(approvedRequest);

      const result = await studentInstructorService.approveStudentRequest(
        "request-1",
        "instructor-2",
        "account-2"
      );

      expect(result.status).toBe("APPROVED");

      // Verify student was transferred
      expect(capturedStudentUpdates[0].data.driving_instructors).toEqual({
        disconnect: { id: "instructor-2" },
        connect: { id: "instructor-1" },
      });

      // Verify notifications were sent
      expect(createNotification).toHaveBeenCalled();
    });

    it("should approve escalated request", async () => {
      const escalatedRequest = { ...mockPendingRequest, status: "ESCALATED" };
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(escalatedRequest);
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const approvedRequest = { ...escalatedRequest, status: "APPROVED" };

      prisma.student.update.mockResolvedValue(mockStudentAssigned);
      prisma.studentInstructorRequest.update.mockResolvedValue(approvedRequest);

      const result = await studentInstructorService.approveStudentRequest(
        "request-1",
        "instructor-2",
        "account-2"
      );

      expect(result.status).toBe("APPROVED");
    });

    it("should throw error if request not found", async () => {
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(null);

      await expect(
        studentInstructorService.approveStudentRequest("invalid-id", "instructor-2", "account-2")
      ).rejects.toThrow(/nicht gefunden|nicht berechtigt/i);
    });

    it("should throw error if approver is not current instructor", async () => {
      // findFirst returns null when instructor_id doesn't match
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(null);

      await expect(
        studentInstructorService.approveStudentRequest("request-1", "instructor-wrong", "account-x")
      ).rejects.toThrow(/nicht gefunden|nicht berechtigt/i);
    });
  });

  // ============= Request Rejection Tests =============

  describe("Request Rejection by Current Instructor", () => {
    const mockPendingRequest = {
      id: "request-1",
      student_id: "student-assigned",
      requesting_instructor_id: "instructor-1",
      current_instructor_id: "instructor-2",
      reason: "SCHEDULE_CONFLICT",
      status: "PENDING",
      student: mockStudentAssigned,
      requesting_instructor: mockInstructor1,
      current_instructor: mockInstructor2,
    };

    it("should reject request with standard reason", async () => {
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(mockPendingRequest);
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const rejectedRequest = {
        ...mockPendingRequest,
        status: "REJECTED",
        rejection_reason: "WORKLOAD_FULL",
        responded_at: new Date(),
      };

      prisma.studentInstructorRequest.update.mockResolvedValue(rejectedRequest);

      const result = await studentInstructorService.rejectStudentRequest(
        "request-1",
        "instructor-2",
        "account-2",
        { rejection_reason: "WORKLOAD_FULL" }
      );

      expect(result.status).toBe("REJECTED");
      expect(result.rejection_reason).toBe("WORKLOAD_FULL");

      // Verify notification was sent to requesting instructor
      expect(createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "WARNING",
          title: expect.stringContaining("abgelehnt"),
        })
      );
    });

    it("should reject request with custom reason", async () => {
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(mockPendingRequest);
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const rejectedRequest = {
        ...mockPendingRequest,
        status: "REJECTED",
        rejection_reason: "OTHER",
        rejection_text: "Student needs more practice with current instructor",
      };

      prisma.studentInstructorRequest.update.mockResolvedValue(rejectedRequest);

      const result = await studentInstructorService.rejectStudentRequest(
        "request-1",
        "instructor-2",
        "account-2",
        {
          rejection_reason: "OTHER",
          rejection_text: "Student needs more practice with current instructor",
        }
      );

      expect(result.status).toBe("REJECTED");
      expect(result.rejection_text).toContain("more practice");
    });

    it("should require custom text when OTHER is selected", async () => {
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(mockPendingRequest);

      await expect(
        studentInstructorService.rejectStudentRequest("request-1", "instructor-2", "account-2", {
          rejection_reason: "OTHER",
          rejection_text: "",
        })
      ).rejects.toThrow(/individueller Grund/i);
    });
  });

  // ============= Request Cancellation Tests =============

  describe("Request Cancellation by Requesting Instructor", () => {
    const mockPendingRequest = {
      id: "request-1",
      student_id: "student-assigned",
      requesting_instructor_id: "instructor-1",
      current_instructor_id: "instructor-2",
      status: "PENDING",
      student: mockStudentAssigned,
      current_instructor: mockInstructor2,
    };

    it("should allow requesting instructor to cancel pending request", async () => {
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(mockPendingRequest);
      prisma.account.findFirst.mockResolvedValue({ id: "account-2" });

      const cancelledRequest = {
        ...mockPendingRequest,
        status: "CANCELLED",
      };

      prisma.studentInstructorRequest.update.mockResolvedValue(cancelledRequest);

      const result = await studentInstructorService.cancelStudentRequest("request-1", "instructor-1");

      expect(result.status).toBe("CANCELLED");

      // Verify notification was sent to current instructor
      expect(createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          title: expect.stringContaining("zurückgezogen"),
        })
      );
    });

    it("should throw error if request not found", async () => {
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(null);

      await expect(
        studentInstructorService.cancelStudentRequest("invalid-id", "instructor-1")
      ).rejects.toThrow(/nicht gefunden|bereits bearbeitet/i);
    });

    it("should not allow cancelling approved request", async () => {
      // findFirst returns null for non-PENDING requests
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(null);

      await expect(
        studentInstructorService.cancelStudentRequest("request-approved", "instructor-1")
      ).rejects.toThrow(/nicht gefunden|bereits bearbeitet/i);
    });
  });

  // ============= Escalation Tests =============

  describe("Request Escalation (7-day timeout)", () => {
    it("should escalate pending requests older than 7 days", async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 8); // 8 days ago

      const oldPendingRequests = [
        {
          id: "request-old-1",
          student_id: "student-1",
          requesting_instructor_id: "instructor-1",
          current_instructor_id: "instructor-2",
          status: "PENDING",
          created_at: oldDate,
          student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
          requesting_instructor: { id: "instructor-1", first_name: "Hans", last_name: "Fahrer" },
          current_instructor: { id: "instructor-2", first_name: "Maria", last_name: "Fahrerin" },
        },
      ];

      prisma.studentInstructorRequest.findMany.mockResolvedValue(oldPendingRequests);
      prisma.studentInstructorRequest.updateMany.mockResolvedValue({ count: 1 });
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const escalatedCount = await studentInstructorService.escalatePendingRequests();

      expect(escalatedCount).toBe(1);
      expect(prisma.studentInstructorRequest.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: { in: ["request-old-1"] },
          }),
          data: expect.objectContaining({
            status: "ESCALATED",
            escalated_at: expect.any(Date),
          }),
        })
      );

      // Verify notifications were sent
      expect(createNotification).toHaveBeenCalled();
    });

    it("should not escalate auto-approved requests (no current instructor)", async () => {
      // Requests without current_instructor_id are auto-approved, so none should be found
      prisma.studentInstructorRequest.findMany.mockResolvedValue([]);
      prisma.studentInstructorRequest.updateMany.mockResolvedValue({ count: 0 });

      const escalatedCount = await studentInstructorService.escalatePendingRequests();

      expect(escalatedCount).toBe(0);
    });

    it("should return 0 when no requests to escalate", async () => {
      prisma.studentInstructorRequest.findMany.mockResolvedValue([]);

      const escalatedCount = await studentInstructorService.escalatePendingRequests();

      expect(escalatedCount).toBe(0);
      expect(prisma.studentInstructorRequest.updateMany).not.toHaveBeenCalled();
    });
  });

  // ============= Admin Approval Tests =============

  describe("Admin Approval of Escalated Requests", () => {
    const mockEscalatedRequest = {
      id: "request-escalated",
      student_id: "student-assigned",
      requesting_instructor_id: "instructor-1",
      current_instructor_id: "instructor-2",
      status: "ESCALATED",
      escalated_at: new Date(),
      student: {
        ...mockStudentAssigned,
        driving_instructors: [{ id: "instructor-2" }],
      },
      requesting_instructor: mockInstructor1,
      current_instructor: mockInstructor2,
    };

    it("should allow admin to approve escalated request", async () => {
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(mockEscalatedRequest);

      const approvedRequest = {
        ...mockEscalatedRequest,
        status: "APPROVED",
        responded_at: new Date(),
        responded_by: "admin-account-1",
      };

      prisma.student.update.mockImplementation((args: any) => {
        capturedStudentUpdates.push(args);
        return mockStudentAssigned;
      });
      prisma.studentInstructorRequest.update.mockResolvedValue(approvedRequest);

      const result = await studentInstructorService.adminApproveStudentRequest(
        "request-escalated",
        "admin-account-1"
      );

      expect(result.status).toBe("APPROVED");
      expect(result.responded_by).toBe("admin-account-1");

      // Verify student was transferred
      expect(capturedStudentUpdates[0].data.driving_instructors).toEqual({
        disconnect: { id: "instructor-2" },
        connect: { id: "instructor-1" },
      });
    });

    it("should throw error for non-escalated request", async () => {
      // findFirst returns null for non-ESCALATED status
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(null);

      await expect(
        studentInstructorService.adminApproveStudentRequest("request-pending", "admin-account-1")
      ).rejects.toThrow(/eskalierte Anfrage nicht gefunden/i);
    });

    it("should handle approval when student has no current instructor", async () => {
      const escalatedNoCurrentInstructor = {
        ...mockEscalatedRequest,
        current_instructor_id: null,
        current_instructor: null,
        student: {
          ...mockStudentUnassigned,
          driving_instructors: [],
        },
      };

      prisma.studentInstructorRequest.findFirst.mockResolvedValue(escalatedNoCurrentInstructor);

      const approvedRequest = {
        ...escalatedNoCurrentInstructor,
        status: "APPROVED",
      };

      prisma.student.update.mockImplementation((args: any) => {
        capturedStudentUpdates.push(args);
        return mockStudentUnassigned;
      });
      prisma.studentInstructorRequest.update.mockResolvedValue(approvedRequest);

      const result = await studentInstructorService.adminApproveStudentRequest(
        "request-escalated",
        "admin-account-1"
      );

      expect(result.status).toBe("APPROVED");

      // Should only connect, not disconnect
      expect(capturedStudentUpdates[0].data.driving_instructors).toEqual({
        connect: { id: "instructor-1" },
      });
    });
  });

  // ============= Available Students Query Tests =============

  describe("Available Students for Instructor", () => {
    it("should return students with matching classes not assigned to instructor", async () => {
      prisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor1);

      const availableStudents = [
        {
          ...mockStudentUnassigned,
          student_requests: [],
        },
        {
          ...mockStudentAssigned,
          student_requests: [],
        },
      ];

      prisma.student.findMany.mockResolvedValue(availableStudents);

      const result = await studentInstructorService.getAvailableStudentsForInstructor("instructor-1");

      expect(result.length).toBeGreaterThan(0);
      // All returned students should have has_own_pending_request and has_other_pending_request properties
      result.forEach((student: any) => {
        expect(student).toHaveProperty("has_own_pending_request");
        expect(student).toHaveProperty("has_other_pending_request");
      });
    });

    it("should show pending request info for students", async () => {
      prisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor1);

      const studentWithPendingRequest = {
        ...mockStudentAssigned,
        student_requests: [
          {
            requesting_instructor: {
              id: "instructor-3",
              first_name: "Other",
              last_name: "Instructor",
            },
          },
        ],
      };

      prisma.student.findMany.mockResolvedValue([studentWithPendingRequest]);

      const result = await studentInstructorService.getAvailableStudentsForInstructor("instructor-1");

      expect(result[0].has_other_pending_request).toBe(true);
      expect(result[0].pending_request_instructor).toBeDefined();
    });

    it("should filter by search query", async () => {
      prisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor1);
      prisma.student.findMany.mockResolvedValue([]);

      await studentInstructorService.getAvailableStudentsForInstructor("instructor-1", "Max");

      expect(prisma.student.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              { first_name: { contains: "Max", mode: "insensitive" } },
            ]),
          }),
        })
      );
    });

    it("should return empty array if instructor has no classes", async () => {
      prisma.drivingInstructor.findUnique.mockResolvedValue({
        ...mockInstructor1,
        training_classes: [],
        classes: [],
      });

      const result = await studentInstructorService.getAvailableStudentsForInstructor("instructor-1");

      expect(result).toEqual([]);
    });

    it("should throw error if instructor not found", async () => {
      prisma.drivingInstructor.findUnique.mockResolvedValue(null);

      await expect(
        studentInstructorService.getAvailableStudentsForInstructor("invalid-id")
      ).rejects.toThrow(/nicht gefunden/i);
    });
  });

  // ============= Request Query Tests =============

  describe("Request Queries", () => {
    describe("Incoming Requests (as Current Instructor)", () => {
      it("should return pending requests for current instructor", async () => {
        const incomingRequests = [
          {
            id: "request-1",
            student_id: "student-1",
            requesting_instructor_id: "instructor-1",
            current_instructor_id: "instructor-2",
            status: "PENDING",
            student: mockStudentAssigned,
            requesting_instructor: mockInstructor1,
            current_instructor: mockInstructor2,
          },
        ];

        prisma.studentInstructorRequest.findMany.mockResolvedValue(incomingRequests);
        prisma.studentInstructorRequest.count
          .mockResolvedValueOnce(1) // total
          .mockResolvedValueOnce(1) // pending
          .mockResolvedValueOnce(0) // escalated
          .mockResolvedValueOnce(0) // approved
          .mockResolvedValueOnce(0); // rejected

        const result = await studentInstructorService.getIncomingStudentRequests("instructor-2");

        expect(result.data.length).toBe(1);
        expect(result.counts.pending).toBe(1);
      });

      it("should filter by status", async () => {
        prisma.studentInstructorRequest.findMany.mockResolvedValue([]);
        prisma.studentInstructorRequest.count.mockResolvedValue(0);

        await studentInstructorService.getIncomingStudentRequests("instructor-2", "ESCALATED");

        expect(prisma.studentInstructorRequest.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              status: "ESCALATED",
            }),
          })
        );
      });
    });

    describe("Outgoing Requests (as Requesting Instructor)", () => {
      it("should return requests made by instructor", async () => {
        const outgoingRequests = [
          {
            id: "request-1",
            student_id: "student-1",
            requesting_instructor_id: "instructor-1",
            current_instructor_id: "instructor-2",
            status: "PENDING",
            student: mockStudentAssigned,
            requesting_instructor: mockInstructor1,
            current_instructor: mockInstructor2,
          },
        ];

        prisma.studentInstructorRequest.findMany.mockResolvedValue(outgoingRequests);
        prisma.studentInstructorRequest.count
          .mockResolvedValueOnce(1) // total
          .mockResolvedValueOnce(1) // pending
          .mockResolvedValueOnce(0) // approved
          .mockResolvedValueOnce(0) // rejected
          .mockResolvedValueOnce(0); // cancelled

        const result = await studentInstructorService.getOutgoingStudentRequests("instructor-1");

        expect(result.data.length).toBe(1);
        expect(result.counts.pending).toBe(1);
      });
    });

    describe("Request Counts", () => {
      it("should return correct counts for incoming and outgoing with pending and total", async () => {
        prisma.studentInstructorRequest.count
          .mockResolvedValueOnce(3) // incoming pending
          .mockResolvedValueOnce(7) // incoming total
          .mockResolvedValueOnce(2) // outgoing pending
          .mockResolvedValueOnce(4); // outgoing total

        const result = await studentInstructorService.getStudentRequestCounts("instructor-1");

        expect(result.incoming).toEqual({ pending: 3, total: 7 });
        expect(result.outgoing).toEqual({ pending: 2, total: 4 });
      });
    });
  });

  // ============= Notification Tests =============

  describe("Notification Triggers", () => {
    it("should send notification on request creation", async () => {
      prisma.student.findUnique.mockResolvedValue(mockStudentAssigned);
      prisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor1);
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(null);
      prisma.account.findFirst.mockResolvedValue({ id: "account-2" });

      prisma.studentInstructorRequest.create.mockResolvedValue({
        id: "request-1",
        status: "PENDING",
        current_instructor_id: "instructor-2",
      });

      await studentInstructorService.createStudentRequest({
        requesting_instructor_id: "instructor-1",
        student_id: "student-assigned",
        reason: "SCHEDULE_CONFLICT",
      });

      // In-app notification
      expect(createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-2",
          entity_type: "STUDENT_REQUEST",
          priority: "HIGH",
        })
      );

      // Push notification
      expect(sendPushNotification).toHaveBeenCalled();
    });

    it("should send notifications on approval", async () => {
      const mockPendingRequest = {
        id: "request-1",
        student_id: "student-1",
        requesting_instructor_id: "instructor-1",
        current_instructor_id: "instructor-2",
        status: "PENDING",
        student: mockStudentAssigned,
        requesting_instructor: mockInstructor1,
        current_instructor: mockInstructor2,
      };

      prisma.studentInstructorRequest.findFirst.mockResolvedValue(mockPendingRequest);
      prisma.account.findFirst
        .mockResolvedValueOnce({ id: "account-instructor-1" })
        .mockResolvedValueOnce({ id: "account-student-1" });
      prisma.student.update.mockResolvedValue(mockStudentAssigned);
      prisma.studentInstructorRequest.update.mockResolvedValue({
        ...mockPendingRequest,
        status: "APPROVED",
      });

      await studentInstructorService.approveStudentRequest("request-1", "instructor-2", "account-2");

      // Should notify requesting instructor
      expect(createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "SUCCESS",
          title: expect.stringContaining("genehmigt"),
        })
      );

      // Should notify student
      expect(createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "INFO",
          title: expect.stringContaining("Fahrlehrer"),
        })
      );
    });

    it("should send notification on rejection", async () => {
      const mockPendingRequest = {
        id: "request-1",
        student_id: "student-1",
        requesting_instructor_id: "instructor-1",
        current_instructor_id: "instructor-2",
        status: "PENDING",
        student: mockStudentAssigned,
        requesting_instructor: mockInstructor1,
        current_instructor: mockInstructor2,
      };

      prisma.studentInstructorRequest.findFirst.mockResolvedValue(mockPendingRequest);
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" });
      prisma.studentInstructorRequest.update.mockResolvedValue({
        ...mockPendingRequest,
        status: "REJECTED",
      });

      await studentInstructorService.rejectStudentRequest(
        "request-1",
        "instructor-2",
        "account-2",
        { rejection_reason: "WORKLOAD_FULL" }
      );

      expect(createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "WARNING",
          title: expect.stringContaining("abgelehnt"),
        })
      );
    });

    it("should send notifications on escalation", async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 8);

      const oldPendingRequests = [
        {
          id: "request-old-1",
          student_id: "student-1",
          requesting_instructor_id: "instructor-1",
          current_instructor_id: "instructor-2",
          status: "PENDING",
          created_at: oldDate,
          student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
          requesting_instructor: { id: "instructor-1", first_name: "Hans", last_name: "Fahrer" },
          current_instructor: { id: "instructor-2", first_name: "Maria", last_name: "Fahrerin" },
        },
      ];

      prisma.studentInstructorRequest.findMany.mockResolvedValue(oldPendingRequests);
      prisma.studentInstructorRequest.updateMany.mockResolvedValue({ count: 1 });
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      await studentInstructorService.escalatePendingRequests();

      // Should notify both requesting and current instructor
      expect(createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "WARNING",
          title: expect.stringContaining("eskaliert"),
        })
      );
    });
  });

  // ============= Complete Flow Tests =============

  describe("Complete Assignment Flows", () => {
    it("should complete flow: Request -> Approve -> Transfer", async () => {
      // Step 1: Create request
      prisma.student.findUnique.mockResolvedValue(mockStudentAssigned);
      prisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor1);
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(null);
      prisma.account.findFirst.mockResolvedValue({ id: "account-2" });

      const pendingRequest = {
        id: "request-1",
        student_id: "student-assigned",
        requesting_instructor_id: "instructor-1",
        current_instructor_id: "instructor-2",
        status: "PENDING",
      };

      prisma.studentInstructorRequest.create.mockResolvedValue(pendingRequest);

      const created = await studentInstructorService.createStudentRequest({
        requesting_instructor_id: "instructor-1",
        student_id: "student-assigned",
        reason: "SCHEDULE_CONFLICT",
      });

      expect(created.status).toBe("PENDING");

      // Step 2: Approve request
      prisma.studentInstructorRequest.findFirst.mockResolvedValue({
        ...pendingRequest,
        student: mockStudentAssigned,
        requesting_instructor: mockInstructor1,
        current_instructor: mockInstructor2,
      });

      const approvedRequest = { ...pendingRequest, status: "APPROVED" };

      prisma.student.update.mockResolvedValue(mockStudentAssigned);
      prisma.studentInstructorRequest.update.mockResolvedValue(approvedRequest);

      const approved = await studentInstructorService.approveStudentRequest(
        "request-1",
        "instructor-2",
        "account-2"
      );

      expect(approved.status).toBe("APPROVED");

      // Verify student transfer
      expect(prisma.student.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            driving_instructors: {
              disconnect: { id: "instructor-2" },
              connect: { id: "instructor-1" },
            },
          }),
        })
      );
    });

    it("should complete flow: Request -> Reject -> No Transfer", async () => {
      // Step 1: Create request
      prisma.student.findUnique.mockResolvedValue(mockStudentAssigned);
      prisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor1);
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(null);
      prisma.account.findFirst.mockResolvedValue({ id: "account-2" });

      const pendingRequest = {
        id: "request-1",
        student_id: "student-assigned",
        requesting_instructor_id: "instructor-1",
        current_instructor_id: "instructor-2",
        status: "PENDING",
      };

      prisma.studentInstructorRequest.create.mockResolvedValue(pendingRequest);

      await studentInstructorService.createStudentRequest({
        requesting_instructor_id: "instructor-1",
        student_id: "student-assigned",
        reason: "SCHEDULE_CONFLICT",
      });

      // Step 2: Reject request
      prisma.studentInstructorRequest.findFirst.mockResolvedValue({
        ...pendingRequest,
        student: mockStudentAssigned,
        requesting_instructor: mockInstructor1,
        current_instructor: mockInstructor2,
      });

      const rejectedRequest = { ...pendingRequest, status: "REJECTED" };

      prisma.studentInstructorRequest.update.mockResolvedValue(rejectedRequest);

      const rejected = await studentInstructorService.rejectStudentRequest(
        "request-1",
        "instructor-2",
        "account-2",
        { rejection_reason: "WORKLOAD_FULL" }
      );

      expect(rejected.status).toBe("REJECTED");

      // Verify student was NOT transferred
      expect(prisma.student.update).not.toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            driving_instructors: expect.anything(),
          }),
        })
      );
    });

    it("should complete flow: Request -> Escalate -> Admin Approve -> Transfer", async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 8);

      // Step 1: Create request (simulated as old)
      const oldPendingRequest = {
        id: "request-old",
        student_id: "student-assigned",
        requesting_instructor_id: "instructor-1",
        current_instructor_id: "instructor-2",
        status: "PENDING",
        created_at: oldDate,
        student: mockStudentAssigned,
        requesting_instructor: mockInstructor1,
        current_instructor: mockInstructor2,
      };

      // Step 2: Escalate
      prisma.studentInstructorRequest.findMany.mockResolvedValue([oldPendingRequest]);
      prisma.studentInstructorRequest.updateMany.mockResolvedValue({ count: 1 });
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      await studentInstructorService.escalatePendingRequests();

      // Step 3: Admin approve
      const escalatedRequest = { ...oldPendingRequest, status: "ESCALATED" };
      prisma.studentInstructorRequest.findFirst.mockResolvedValue(escalatedRequest);

      const approvedRequest = { ...escalatedRequest, status: "APPROVED" };

      prisma.student.update.mockResolvedValue(mockStudentAssigned);
      prisma.studentInstructorRequest.update.mockResolvedValue(approvedRequest);

      const approved = await studentInstructorService.adminApproveStudentRequest(
        "request-old",
        "admin-account"
      );

      expect(approved.status).toBe("APPROVED");
    });
  });

  // ============= Localization Tests =============

  describe("Localization Helpers", () => {
    it("should return German reason text", () => {
      const reasonText = studentInstructorService.getLocalizedRequestReason("SCHEDULE_CONFLICT");
      expect(reasonText).toBe("Terminkonflikt mit aktuellem Fahrlehrer");
    });

    it("should return German rejection text", () => {
      const rejectionText = studentInstructorService.getLocalizedRejectionReason("WORKLOAD_FULL");
      expect(rejectionText).toBe("Zu viele Fahrschüler");
    });
  });
});
