/**
 * Student Instructor Request Service Unit Tests
 *
 * Tests instructor requests to add students to their roster:
 * - getAvailableStudentsForInstructor - Get students instructor can request
 * - createStudentRequest - Create a new student request
 * - approveStudentRequest - Approve a request (by current instructor)
 * - rejectStudentRequest - Reject a request (by current instructor)
 * - cancelStudentRequest - Cancel a request (by requesting instructor)
 * - getIncomingStudentRequests - Get requests for current instructor
 * - getOutgoingStudentRequests - Get requests made by instructor
 * - getStudentRequestCounts - Get pending request counts
 * - escalatePendingRequests - Escalate old requests to admin
 * - adminApproveStudentRequest - Admin approval for escalated requests
 * - getLocalizedRequestReason - Get German reason text
 * - getLocalizedRejectionReason - Get German rejection text
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  account: {
    findFirst: jest.fn(),
  },
  drivingInstructor: {
    findUnique: jest.fn(),
  },
  student: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  },
  studentInstructorRequest: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    count: jest.fn(),
  },
  $transaction: jest.fn(),
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock push notification service
const mockSendPushNotification = jest.fn().mockResolvedValue(undefined);
jest.unstable_mockModule("../../../../../src/services/push-notification-service.js", () => ({
  sendPushNotification: mockSendPushNotification,
  fireWebPushIfEnabled: jest.fn().mockResolvedValue(undefined),
}));

// Mock notification service
const mockCreateNotification = jest.fn().mockResolvedValue(undefined);
jest.unstable_mockModule("../../../../../src/services/notification-service.js", () => ({
  createNotification: mockCreateNotification,
}));

describe("StudentInstructorRequestService", () => {
  let studentInstructorRequestService: any;

  const mockInstructor = {
    id: "instructor-1",
    first_name: "Hans",
    last_name: "Schmidt",
    training_classes: ["B", "BE"],
    classes: [{ name: "B" }, { name: "BE" }],
  };

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    telephone: "+49123456789",
    status: "ACTIVE",
    classes: [{ id: "class-1", name: "B" }],
    driving_instructors: [],
    image: null,
  };

  const mockStudentWithInstructor = {
    ...mockStudent,
    driving_instructors: [
      { id: "instructor-2", first_name: "Klaus", last_name: "Weber" },
    ],
  };

  const mockRequest = {
    id: "request-1",
    student_id: "student-1",
    requesting_instructor_id: "instructor-1",
    current_instructor_id: "instructor-2",
    reason: "SCHEDULE_CONFLICT",
    reason_text: null,
    status: "PENDING",
    created_at: new Date(),
    student: mockStudent,
    requesting_instructor: mockInstructor,
    current_instructor: { id: "instructor-2", first_name: "Klaus", last_name: "Weber" },
  };

  beforeAll(async () => {
    studentInstructorRequestService = await import(
      "../../../../../src/services/db/fahrschule/studentInstructorRequest.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getLocalizedRequestReason", () => {
    it("should return German text for SCHEDULE_CONFLICT", () => {
      const result = studentInstructorRequestService.getLocalizedRequestReason("SCHEDULE_CONFLICT");
      expect(result).toBe("Terminkonflikt mit aktuellem Fahrlehrer");
    });

    it("should return German text for STUDENT_PREFERENCE", () => {
      const result = studentInstructorRequestService.getLocalizedRequestReason("STUDENT_PREFERENCE");
      expect(result).toBe("Fahrschüler bevorzugt diesen Fahrlehrer");
    });

    it("should return German text for LANGUAGE_BARRIER", () => {
      const result = studentInstructorRequestService.getLocalizedRequestReason("LANGUAGE_BARRIER");
      expect(result).toBe("Sprachbarriere mit aktuellem Fahrlehrer");
    });

    it("should return German text for TEACHING_STYLE", () => {
      const result = studentInstructorRequestService.getLocalizedRequestReason("TEACHING_STYLE");
      expect(result).toBe("Bevorzugt anderen Lehrstil");
    });

    it("should return German text for LOCATION_PROXIMITY", () => {
      const result = studentInstructorRequestService.getLocalizedRequestReason("LOCATION_PROXIMITY");
      expect(result).toBe("Fahrlehrer ist näher zum Wohnort");
    });

    it("should return German text for AVAILABILITY", () => {
      const result = studentInstructorRequestService.getLocalizedRequestReason("AVAILABILITY");
      expect(result).toBe("Fahrlehrer hat mehr freie Termine");
    });

    it("should return German text for SPECIALIZATION", () => {
      const result = studentInstructorRequestService.getLocalizedRequestReason("SPECIALIZATION");
      expect(result).toBe("Fahrlehrer ist auf benötigte Klasse spezialisiert");
    });

    it("should return German text for OTHER", () => {
      const result = studentInstructorRequestService.getLocalizedRequestReason("OTHER");
      expect(result).toBe("Anderer Grund");
    });

    it("should return the reason itself for unknown reason", () => {
      const result = studentInstructorRequestService.getLocalizedRequestReason("UNKNOWN_REASON");
      expect(result).toBe("UNKNOWN_REASON");
    });
  });

  describe("getLocalizedRejectionReason", () => {
    it("should return German text for WORKLOAD_FULL", () => {
      const result = studentInstructorRequestService.getLocalizedRejectionReason("WORKLOAD_FULL");
      expect(result).toBe("Zu viele Fahrschüler");
    });

    it("should return German text for SCHEDULE_CONFLICT", () => {
      const result = studentInstructorRequestService.getLocalizedRejectionReason("SCHEDULE_CONFLICT");
      expect(result).toBe("Terminkonflikt");
    });

    it("should return German text for CLASS_MISMATCH", () => {
      const result = studentInstructorRequestService.getLocalizedRejectionReason("CLASS_MISMATCH");
      expect(result).toBe("Klasse nicht unterrichtet");
    });

    it("should return German text for STUDENT_NOT_READY", () => {
      const result = studentInstructorRequestService.getLocalizedRejectionReason("STUDENT_NOT_READY");
      expect(result).toBe("Fahrschüler noch nicht bereit");
    });

    it("should return German text for PERSONAL_REASONS", () => {
      const result = studentInstructorRequestService.getLocalizedRejectionReason("PERSONAL_REASONS");
      expect(result).toBe("Persönliche Gründe");
    });

    it("should return German text for OTHER", () => {
      const result = studentInstructorRequestService.getLocalizedRejectionReason("OTHER");
      expect(result).toBe("Anderer Grund");
    });

    it("should return the reason itself for unknown reason", () => {
      const result = studentInstructorRequestService.getLocalizedRejectionReason("UNKNOWN_REASON");
      expect(result).toBe("UNKNOWN_REASON");
    });
  });

  describe("getAvailableStudentsForInstructor", () => {
    it("should return available students for instructor", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
      mockPrisma.student.findMany.mockResolvedValue([
        {
          ...mockStudent,
          student_requests: [],
        },
      ]);

      const result = await studentInstructorRequestService.getAvailableStudentsForInstructor(
        "instructor-1"
      );

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("student-1");
      expect(result[0].has_own_pending_request).toBe(false);
      expect(result[0].has_other_pending_request).toBe(false);
    });

    it("should throw error when instructor not found", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(null);

      await expect(
        studentInstructorRequestService.getAvailableStudentsForInstructor("non-existent")
      ).rejects.toThrow("Fahrlehrer nicht gefunden");
    });

    it("should return empty array when instructor has no classes", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        ...mockInstructor,
        training_classes: [],
        classes: [],
      });

      const result = await studentInstructorRequestService.getAvailableStudentsForInstructor(
        "instructor-1"
      );

      expect(result).toEqual([]);
    });

    it("should filter students by search query", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
      mockPrisma.student.findMany.mockResolvedValue([
        {
          ...mockStudent,
          student_requests: [],
        },
      ]);

      await studentInstructorRequestService.getAvailableStudentsForInstructor(
        "instructor-1",
        "Max"
      );

      expect(mockPrisma.student.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({ first_name: { contains: "Max", mode: "insensitive" } }),
            ]),
          }),
        })
      );
    });

    it("should indicate when student has pending request", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
      mockPrisma.student.findMany.mockResolvedValue([
        {
          ...mockStudent,
          student_requests: [
            {
              requesting_instructor: { id: "instructor-3", first_name: "Peter", last_name: "Müller" },
            },
          ],
        },
      ]);

      const result = await studentInstructorRequestService.getAvailableStudentsForInstructor(
        "instructor-1"
      );

      expect(result[0].has_other_pending_request).toBe(true);
      expect(result[0].pending_request_instructor).toEqual({
        id: "instructor-3",
        first_name: "Peter",
        last_name: "Müller",
      });
    });

    it("should include current instructor if student is assigned", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
      mockPrisma.student.findMany.mockResolvedValue([
        {
          ...mockStudentWithInstructor,
          student_requests: [],
        },
      ]);

      const result = await studentInstructorRequestService.getAvailableStudentsForInstructor(
        "instructor-1"
      );

      expect(result[0].current_instructor).toEqual({
        id: "instructor-2",
        first_name: "Klaus",
        last_name: "Weber",
      });
    });
  });

  describe("createStudentRequest", () => {
    it("should create request for unassigned student and auto-approve", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(null);
      mockPrisma.studentInstructorRequest.create.mockResolvedValue({
        ...mockRequest,
        current_instructor_id: null,
      });
      mockPrisma.studentInstructorRequest.findUnique.mockResolvedValue({
        ...mockRequest,
        current_instructor_id: null,
      });
      mockPrisma.student.update.mockResolvedValue(mockStudent);
      mockPrisma.studentInstructorRequest.update.mockResolvedValue({
        ...mockRequest,
        status: "APPROVED",
      });
      mockPrisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const result = await studentInstructorRequestService.createStudentRequest({
        requesting_instructor_id: "instructor-1",
        student_id: "student-1",
        reason: "STUDENT_PREFERENCE",
      });

      expect(result.status).toBe("APPROVED");
    });

    it("should create pending request for student with instructor", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudentWithInstructor);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(null);
      mockPrisma.studentInstructorRequest.create.mockResolvedValue(mockRequest);
      mockPrisma.account.findFirst.mockResolvedValue({ id: "account-2" });

      const result = await studentInstructorRequestService.createStudentRequest({
        requesting_instructor_id: "instructor-1",
        student_id: "student-1",
        reason: "SCHEDULE_CONFLICT",
      });

      expect(result.status).toBe("PENDING");
      expect(mockCreateNotification).toHaveBeenCalled();
    });

    it("should throw error when student not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(
        studentInstructorRequestService.createStudentRequest({
          requesting_instructor_id: "instructor-1",
          student_id: "non-existent",
          reason: "OTHER",
        })
      ).rejects.toThrow("Fahrschüler nicht gefunden");
    });

    it("should throw error when student is inactive", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        status: "INACTIVE",
      });

      await expect(
        studentInstructorRequestService.createStudentRequest({
          requesting_instructor_id: "instructor-1",
          student_id: "student-1",
          reason: "OTHER",
        })
      ).rejects.toThrow("Fahrschüler ist inaktiv oder gesperrt");
    });

    it("should throw error when student is suspended", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        status: "SUSPENDED",
      });

      await expect(
        studentInstructorRequestService.createStudentRequest({
          requesting_instructor_id: "instructor-1",
          student_id: "student-1",
          reason: "OTHER",
        })
      ).rejects.toThrow("Fahrschüler ist inaktiv oder gesperrt");
    });

    it("should throw error when instructor not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(null);

      await expect(
        studentInstructorRequestService.createStudentRequest({
          requesting_instructor_id: "non-existent",
          student_id: "student-1",
          reason: "OTHER",
        })
      ).rejects.toThrow("Fahrlehrer nicht gefunden");
    });

    it("should throw error when no common classes", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        classes: [{ id: "class-2", name: "A" }],
      });
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);

      await expect(
        studentInstructorRequestService.createStudentRequest({
          requesting_instructor_id: "instructor-1",
          student_id: "student-1",
          reason: "OTHER",
        })
      ).rejects.toThrow("Sie unterrichten keine der Klassen");
    });

    it("should throw error when student already assigned to instructor", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        driving_instructors: [{ id: "instructor-1", first_name: "Hans", last_name: "Schmidt" }],
      });
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);

      await expect(
        studentInstructorRequestService.createStudentRequest({
          requesting_instructor_id: "instructor-1",
          student_id: "student-1",
          reason: "OTHER",
        })
      ).rejects.toThrow("Der Fahrschüler ist bereits Ihnen zugewiesen");
    });

    it("should throw error when pending request already exists", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(mockRequest);

      await expect(
        studentInstructorRequestService.createStudentRequest({
          requesting_instructor_id: "instructor-1",
          student_id: "student-1",
          reason: "OTHER",
        })
      ).rejects.toThrow("Sie haben bereits eine ausstehende Anfrage");
    });
  });

  describe("approveStudentRequest", () => {
    it("should approve request and reassign student", async () => {
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue({
        ...mockRequest,
        student: {
          ...mockStudent,
          driving_instructors: [{ id: "instructor-2" }],
        },
      });
      mockPrisma.student.update.mockResolvedValue(mockStudent);
      mockPrisma.studentInstructorRequest.update.mockResolvedValue({
        ...mockRequest,
        status: "APPROVED",
      });
      mockPrisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const result = await studentInstructorRequestService.approveStudentRequest(
        "request-1",
        "instructor-2",
        "account-2"
      );

      expect(result.status).toBe("APPROVED");
      expect(mockPrisma.student.update).toHaveBeenCalled();
    });

    it("should throw error when request not found", async () => {
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(null);

      await expect(
        studentInstructorRequestService.approveStudentRequest(
          "non-existent",
          "instructor-2",
          "account-2"
        )
      ).rejects.toThrow("Anfrage nicht gefunden oder Sie sind nicht berechtigt");
    });

    it("should send notifications on approval", async () => {
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue({
        ...mockRequest,
        student: {
          ...mockStudent,
          driving_instructors: [{ id: "instructor-2" }],
        },
      });
      mockPrisma.student.update.mockResolvedValue(mockStudent);
      mockPrisma.studentInstructorRequest.update.mockResolvedValue({
        ...mockRequest,
        status: "APPROVED",
      });
      mockPrisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      await studentInstructorRequestService.approveStudentRequest(
        "request-1",
        "instructor-2",
        "account-2"
      );

      expect(mockCreateNotification).toHaveBeenCalled();
      expect(mockSendPushNotification).toHaveBeenCalled();
    });
  });

  describe("rejectStudentRequest", () => {
    it("should reject request with reason", async () => {
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(mockRequest);
      mockPrisma.studentInstructorRequest.update.mockResolvedValue({
        ...mockRequest,
        status: "REJECTED",
        rejection_reason: "WORKLOAD_FULL",
      });
      mockPrisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const result = await studentInstructorRequestService.rejectStudentRequest(
        "request-1",
        "instructor-2",
        "account-2",
        { rejection_reason: "WORKLOAD_FULL" }
      );

      expect(result.status).toBe("REJECTED");
    });

    it("should throw error when request not found", async () => {
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(null);

      await expect(
        studentInstructorRequestService.rejectStudentRequest(
          "non-existent",
          "instructor-2",
          "account-2",
          { rejection_reason: "WORKLOAD_FULL" }
        )
      ).rejects.toThrow("Anfrage nicht gefunden oder Sie sind nicht berechtigt");
    });

    it("should require custom text for OTHER reason", async () => {
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(mockRequest);

      await expect(
        studentInstructorRequestService.rejectStudentRequest(
          "request-1",
          "instructor-2",
          "account-2",
          { rejection_reason: "OTHER" }
        )
      ).rejects.toThrow("Ein individueller Grund ist erforderlich");
    });

    it("should accept OTHER reason with custom text", async () => {
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(mockRequest);
      mockPrisma.studentInstructorRequest.update.mockResolvedValue({
        ...mockRequest,
        status: "REJECTED",
        rejection_reason: "OTHER",
        rejection_text: "Custom reason",
      });
      mockPrisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const result = await studentInstructorRequestService.rejectStudentRequest(
        "request-1",
        "instructor-2",
        "account-2",
        { rejection_reason: "OTHER", rejection_text: "Custom reason" }
      );

      expect(result.status).toBe("REJECTED");
    });
  });

  describe("cancelStudentRequest", () => {
    it("should cancel pending request", async () => {
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(mockRequest);
      mockPrisma.studentInstructorRequest.update.mockResolvedValue({
        ...mockRequest,
        status: "CANCELLED",
      });
      mockPrisma.account.findFirst.mockResolvedValue({ id: "account-2" });

      const result = await studentInstructorRequestService.cancelStudentRequest(
        "request-1",
        "instructor-1"
      );

      expect(result.status).toBe("CANCELLED");
    });

    it("should throw error when request not found", async () => {
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(null);

      await expect(
        studentInstructorRequestService.cancelStudentRequest("non-existent", "instructor-1")
      ).rejects.toThrow("Anfrage nicht gefunden oder bereits bearbeitet");
    });

    it("should notify current instructor when cancelling", async () => {
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(mockRequest);
      mockPrisma.studentInstructorRequest.update.mockResolvedValue({
        ...mockRequest,
        status: "CANCELLED",
      });
      mockPrisma.account.findFirst.mockResolvedValue({ id: "account-2" });

      await studentInstructorRequestService.cancelStudentRequest("request-1", "instructor-1");

      expect(mockCreateNotification).toHaveBeenCalled();
    });
  });

  describe("getIncomingStudentRequests", () => {
    it("should return incoming requests for instructor", async () => {
      mockPrisma.studentInstructorRequest.findMany.mockResolvedValue([mockRequest]);
      mockPrisma.studentInstructorRequest.count
        .mockResolvedValueOnce(1) // total
        .mockResolvedValueOnce(1) // pending
        .mockResolvedValueOnce(0) // escalated
        .mockResolvedValueOnce(0) // approved
        .mockResolvedValueOnce(0); // rejected

      const result = await studentInstructorRequestService.getIncomingStudentRequests(
        "instructor-2"
      );

      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.counts.pending).toBe(1);
    });

    it("should filter by status", async () => {
      mockPrisma.studentInstructorRequest.findMany.mockResolvedValue([mockRequest]);
      mockPrisma.studentInstructorRequest.count
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0);

      await studentInstructorRequestService.getIncomingStudentRequests("instructor-2", "PENDING");

      expect(mockPrisma.studentInstructorRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PENDING",
          }),
        })
      );
    });

    it("should filter by multiple statuses", async () => {
      mockPrisma.studentInstructorRequest.findMany.mockResolvedValue([mockRequest]);
      mockPrisma.studentInstructorRequest.count
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0);

      await studentInstructorRequestService.getIncomingStudentRequests("instructor-2", [
        "PENDING",
        "ESCALATED",
      ]);

      expect(mockPrisma.studentInstructorRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: { in: ["PENDING", "ESCALATED"] },
          }),
        })
      );
    });
  });

  describe("getOutgoingStudentRequests", () => {
    it("should return outgoing requests for instructor", async () => {
      mockPrisma.studentInstructorRequest.findMany.mockResolvedValue([mockRequest]);
      mockPrisma.studentInstructorRequest.count
        .mockResolvedValueOnce(1) // total
        .mockResolvedValueOnce(1) // pending
        .mockResolvedValueOnce(0) // approved
        .mockResolvedValueOnce(0) // rejected
        .mockResolvedValueOnce(0); // cancelled

      const result = await studentInstructorRequestService.getOutgoingStudentRequests(
        "instructor-1"
      );

      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.counts.pending).toBe(1);
    });

    it("should filter by status", async () => {
      mockPrisma.studentInstructorRequest.findMany.mockResolvedValue([]);
      mockPrisma.studentInstructorRequest.count
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0);

      await studentInstructorRequestService.getOutgoingStudentRequests("instructor-1", "APPROVED");

      expect(mockPrisma.studentInstructorRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "APPROVED",
          }),
        })
      );
    });
  });

  describe("getStudentRequestCounts", () => {
    it("should return incoming and outgoing counts with pending and total", async () => {
      mockPrisma.studentInstructorRequest.count
        .mockResolvedValueOnce(2) // incoming pending
        .mockResolvedValueOnce(5) // incoming total
        .mockResolvedValueOnce(1) // outgoing pending
        .mockResolvedValueOnce(3); // outgoing total

      const result = await studentInstructorRequestService.getStudentRequestCounts("instructor-1");

      expect(result.incoming).toEqual({ pending: 2, total: 5 });
      expect(result.outgoing).toEqual({ pending: 1, total: 3 });
    });
  });

  describe("escalatePendingRequests", () => {
    it("should escalate old pending requests", async () => {
      const oldRequest = {
        ...mockRequest,
        created_at: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000), // 8 days ago
      };

      mockPrisma.studentInstructorRequest.findMany.mockResolvedValue([oldRequest]);
      mockPrisma.studentInstructorRequest.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const result = await studentInstructorRequestService.escalatePendingRequests();

      expect(result).toBe(1);
      expect(mockPrisma.studentInstructorRequest.updateMany).toHaveBeenCalled();
    });

    it("should return 0 when no requests to escalate", async () => {
      mockPrisma.studentInstructorRequest.findMany.mockResolvedValue([]);

      const result = await studentInstructorRequestService.escalatePendingRequests();

      expect(result).toBe(0);
      expect(mockPrisma.studentInstructorRequest.updateMany).not.toHaveBeenCalled();
    });

    it("should send notifications on escalation", async () => {
      const oldRequest = {
        ...mockRequest,
        created_at: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
      };

      mockPrisma.studentInstructorRequest.findMany.mockResolvedValue([oldRequest]);
      mockPrisma.studentInstructorRequest.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      await studentInstructorRequestService.escalatePendingRequests();

      expect(mockCreateNotification).toHaveBeenCalled();
    });
  });

  describe("adminApproveStudentRequest", () => {
    it("should approve escalated request by admin", async () => {
      const escalatedRequest = {
        ...mockRequest,
        status: "ESCALATED",
        student: {
          ...mockStudent,
          driving_instructors: [{ id: "instructor-2" }],
        },
      };

      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(escalatedRequest);
      mockPrisma.student.update.mockResolvedValue(mockStudent);
      mockPrisma.studentInstructorRequest.update.mockResolvedValue({
        ...mockRequest,
        status: "APPROVED",
      });

      const result = await studentInstructorRequestService.adminApproveStudentRequest(
        "request-1",
        "admin-account-1"
      );

      expect(result.status).toBe("APPROVED");
    });

    it("should throw error when escalated request not found", async () => {
      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(null);

      await expect(
        studentInstructorRequestService.adminApproveStudentRequest("non-existent", "admin-account-1")
      ).rejects.toThrow("Eskalierte Anfrage nicht gefunden");
    });

    it("should handle request without current instructor", async () => {
      const escalatedRequest = {
        ...mockRequest,
        status: "ESCALATED",
        current_instructor_id: null,
        student: {
          ...mockStudent,
          driving_instructors: [],
        },
      };

      mockPrisma.studentInstructorRequest.findFirst.mockResolvedValue(escalatedRequest);
      mockPrisma.student.update.mockResolvedValue(mockStudent);
      mockPrisma.studentInstructorRequest.update.mockResolvedValue({
        ...mockRequest,
        status: "APPROVED",
      });

      const result = await studentInstructorRequestService.adminApproveStudentRequest(
        "request-1",
        "admin-account-1"
      );

      expect(result.status).toBe("APPROVED");
      // Verify that disconnect was not called
      expect(mockPrisma.student.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            driving_instructors: expect.objectContaining({
              connect: expect.any(Object),
            }),
          }),
        })
      );
    });
  });
});
