import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn) => fn),
}));

// Mock the service module
const mockService = {
  getAvailableStudentsForInstructor: jest.fn(),
  createStudentRequest: jest.fn(),
  approveStudentRequest: jest.fn(),
  rejectStudentRequest: jest.fn(),
  cancelStudentRequest: jest.fn(),
  getIncomingStudentRequests: jest.fn(),
  getOutgoingStudentRequests: jest.fn(),
  getStudentRequestCounts: jest.fn(),
};

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/studentInstructorRequest.js",
  () => ({
    __esModule: true,
    ...mockService,
  })
);

// Mock translation helpers
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    studentRequest: {
      created: () => "Student request created successfully",
      autoApproved: () => "Student assigned successfully",
      approved: () => "Transfer request approved",
      rejected: () => "Transfer request rejected",
      cancelled: () => "Transfer request cancelled",
    },
    error: {
      auth: {
        accessDenied: () => "Access denied",
      },
      studentRequest: {
        missingFields: () => "Missing required fields",
        invalidReason: () => "Invalid reason",
        invalidRejectionReason: () => "Invalid rejection reason",
      },
    },
  })),
}));

// Import controller functions dynamically after all mocks
const {
  getAvailableStudents,
  createRequest,
  getIncoming,
  getOutgoing,
  getCounts,
  approve,
  reject,
  cancel,
} = await import(
  "../../../../src/controllers/fahrschule/studentInstructorRequestController.js"
);

describe("Student Instructor Request Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockStudentRequest = {
    id: "request-1",
    student_id: "student-1",
    requesting_instructor_id: "instructor-1",
    current_instructor_id: "instructor-2",
    reason: "SPECIALIZATION",
    status: "PENDING",
    created_at: new Date(),
  };

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@test.com",
    current_instructor_id: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      account: {
        id: "account-1",
        entity_type: "INSTRUCTOR",
        entity_id: "instructor-1",
      },
      getLanguage: jest.fn().mockReturnValue("en"),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    mockNext = jest.fn();
  });

  describe("getAvailableStudents", () => {
    it("should return available students for instructor", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockService.getAvailableStudentsForInstructor.mockResolvedValue([mockStudent]);

      await getAvailableStudents(mockReq, mockRes, mockNext);

      expect(mockService.getAvailableStudentsForInstructor).toHaveBeenCalledWith(
        "instructor-1",
        undefined
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: [mockStudent],
      });
    });

    it("should filter by search query", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockReq.query.search = "Max";
      mockService.getAvailableStudentsForInstructor.mockResolvedValue([mockStudent]);

      await getAvailableStudents(mockReq, mockRes, mockNext);

      expect(mockService.getAvailableStudentsForInstructor).toHaveBeenCalledWith(
        "instructor-1",
        "Max"
      );
    });

    it("should return 403 if instructor ID does not match", async () => {
      mockReq.params.instructorId = "instructor-2";

      await getAvailableStudents(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Access denied",
      });
    });
  });

  describe("createRequest", () => {
    it("should create a student request with pending status", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockReq.body = {
        student_id: "student-1",
        reason: "SPECIALIZATION",
        reason_text: "I specialize in this student's license class",
      };
      mockService.createStudentRequest.mockResolvedValue(mockStudentRequest);

      await createRequest(mockReq, mockRes, mockNext);

      expect(mockService.createStudentRequest).toHaveBeenCalledWith({
        requesting_instructor_id: "instructor-1",
        student_id: "student-1",
        reason: "SPECIALIZATION",
        reason_text: "I specialize in this student's license class",
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Student request created successfully",
        data: mockStudentRequest,
      });
    });

    it("should return auto-approved message when student is unassigned", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockReq.body = {
        student_id: "student-1",
        reason: "SPECIALIZATION",
      };
      mockService.createStudentRequest.mockResolvedValue({
        ...mockStudentRequest,
        status: "APPROVED",
      });

      await createRequest(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "Student assigned successfully",
        })
      );
    });

    it("should return 400 if required fields are missing", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockReq.body = { student_id: "student-1" };

      await createRequest(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Missing required fields",
      });
    });

    it("should return 400 if reason is invalid", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockReq.body = {
        student_id: "student-1",
        reason: "INVALID_REASON",
      };

      await createRequest(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Invalid reason",
      });
    });
  });

  describe("getIncoming", () => {
    it("should return incoming requests with counts", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockService.getIncomingStudentRequests.mockResolvedValue({
        data: [mockStudentRequest],
        total: 1,
        counts: { PENDING: 1, APPROVED: 0, REJECTED: 0, CANCELLED: 0 },
      });

      await getIncoming(mockReq, mockRes, mockNext);

      expect(mockService.getIncomingStudentRequests).toHaveBeenCalledWith(
        "instructor-1",
        undefined
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: [mockStudentRequest],
        total: 1,
        counts: { PENDING: 1, APPROVED: 0, REJECTED: 0, CANCELLED: 0 },
      });
    });

    it("should filter by status", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockReq.query.status = "PENDING";
      mockService.getIncomingStudentRequests.mockResolvedValue({
        data: [mockStudentRequest],
        total: 1,
        counts: { PENDING: 1, APPROVED: 0, REJECTED: 0, CANCELLED: 0 },
      });

      await getIncoming(mockReq, mockRes, mockNext);

      expect(mockService.getIncomingStudentRequests).toHaveBeenCalledWith(
        "instructor-1",
        ["PENDING"]
      );
    });
  });

  describe("getOutgoing", () => {
    it("should return outgoing requests with counts", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockService.getOutgoingStudentRequests.mockResolvedValue({
        data: [mockStudentRequest],
        total: 1,
        counts: { PENDING: 1, APPROVED: 0, REJECTED: 0, CANCELLED: 0 },
      });

      await getOutgoing(mockReq, mockRes, mockNext);

      expect(mockService.getOutgoingStudentRequests).toHaveBeenCalledWith(
        "instructor-1",
        undefined
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: [mockStudentRequest],
        total: 1,
        counts: { PENDING: 1, APPROVED: 0, REJECTED: 0, CANCELLED: 0 },
      });
    });
  });

  describe("getCounts", () => {
    it("should return request counts", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockService.getStudentRequestCounts.mockResolvedValue({
        incoming: { pending: 2, total: 5 },
        outgoing: { pending: 1, total: 3 },
      });

      await getCounts(mockReq, mockRes, mockNext);

      expect(mockService.getStudentRequestCounts).toHaveBeenCalledWith("instructor-1");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: {
          incoming: { pending: 2, total: 5 },
          outgoing: { pending: 1, total: 3 },
        },
      });
    });
  });

  describe("approve", () => {
    it("should approve a student request", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockReq.params.requestId = "request-1";
      mockService.approveStudentRequest.mockResolvedValue({
        ...mockStudentRequest,
        status: "APPROVED",
      });

      await approve(mockReq, mockRes, mockNext);

      expect(mockService.approveStudentRequest).toHaveBeenCalledWith(
        "request-1",
        "instructor-1",
        "account-1"
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Transfer request approved",
        data: expect.objectContaining({ status: "APPROVED" }),
      });
    });
  });

  describe("reject", () => {
    it("should reject a student request with reason", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockReq.params.requestId = "request-1";
      mockReq.body = {
        rejection_reason: "WORKLOAD_FULL",
        rejection_text: "I am currently at capacity",
      };
      mockService.rejectStudentRequest.mockResolvedValue({
        ...mockStudentRequest,
        status: "REJECTED",
      });

      await reject(mockReq, mockRes, mockNext);

      expect(mockService.rejectStudentRequest).toHaveBeenCalledWith(
        "request-1",
        "instructor-1",
        "account-1",
        {
          rejection_reason: "WORKLOAD_FULL",
          rejection_text: "I am currently at capacity",
        }
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Transfer request rejected",
        data: expect.objectContaining({ status: "REJECTED" }),
      });
    });

    it("should return 400 if rejection reason is missing", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockReq.params.requestId = "request-1";
      mockReq.body = {};

      await reject(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Missing required fields",
      });
    });

    it("should return 400 if rejection reason is invalid", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockReq.params.requestId = "request-1";
      mockReq.body = {
        rejection_reason: "INVALID_REASON",
      };

      await reject(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Invalid rejection reason",
      });
    });
  });

  describe("cancel", () => {
    it("should cancel a student request", async () => {
      mockReq.params.instructorId = "instructor-1";
      mockReq.params.requestId = "request-1";
      mockService.cancelStudentRequest.mockResolvedValue({
        ...mockStudentRequest,
        status: "CANCELLED",
      });

      await cancel(mockReq, mockRes, mockNext);

      expect(mockService.cancelStudentRequest).toHaveBeenCalledWith(
        "request-1",
        "instructor-1"
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Transfer request cancelled",
        data: expect.objectContaining({ status: "CANCELLED" }),
      });
    });
  });
});
