import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock session service
jest.unstable_mockModule("../../../src/services/db/auth/session-service.js", () => ({
  __esModule: true,
  getEntityAuditLogsService: jest.fn(),
  getAuditLogsService: jest.fn(),
  getMyAuditLogsService: jest.fn(),
}));

// Mock prisma client
jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    lessonAttendance: {
      findMany: jest.fn(),
    },
    auditLog: {
      findMany: jest.fn(),
    },
  },
}));

// Mock appError
jest.unstable_mockModule("../../../src/middleware/appError.js", () => {
  class BadRequestError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
      this.statusCode = 400;
    }
  }
  return {
    __esModule: true,
    BadRequestError,
  };
});

// Import mocked services
const sessionService = (await import("../../../src/services/db/auth/session-service.js")) as any;
const prisma = (await import("../../../src/prismaClient.js")) as any;

// Import controller functions
const {
  getEntityAuditLogsController,
  getAccountAuditLogsController,
  getLessonHistoryController,
} = await import("../../../src/controllers/audit-controller.js");

describe("Audit Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getEntityAuditLogsController", () => {
    const mockAuditLogs = [
      {
        id: "log-1",
        entity: "Student",
        entity_id: "student-1",
        action: "CREATE",
        old_values: null,
        new_values: { first_name: "John" },
        created_at: new Date(),
        account: {
          id: "account-1",
          email: "admin@example.com",
          entity_type: "User",
          entity_id: "user-1",
          User: { first_name: "Admin", last_name: "User", middle_name: null },
        },
      },
      {
        id: "log-2",
        entity: "Student",
        entity_id: "student-1",
        action: "UPDATE",
        old_values: { first_name: "John" },
        new_values: { first_name: "Johnny" },
        created_at: new Date(),
        account: {
          id: "account-1",
          email: "admin@example.com",
          entity_type: "User",
          entity_id: "user-1",
          User: { first_name: "Admin", last_name: "User", middle_name: null },
        },
      },
    ];

    it("should get entity audit logs successfully", async () => {
      mockReq.params = { entity: "Student", entity_id: "student-1" };
      mockReq.query = { limit: "50" };
      sessionService.getEntityAuditLogsService.mockResolvedValue(mockAuditLogs);

      await getEntityAuditLogsController(mockReq, mockRes, mockNext);

      expect(sessionService.getEntityAuditLogsService).toHaveBeenCalledWith("Student", "student-1", 50);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Audit logs retrieved successfully",
        data: mockAuditLogs,
      });
    });

    it("should use default limit when not provided", async () => {
      mockReq.params = { entity: "Student", entity_id: "student-1" };
      mockReq.query = {};
      sessionService.getEntityAuditLogsService.mockResolvedValue(mockAuditLogs);

      await getEntityAuditLogsController(mockReq, mockRes, mockNext);

      expect(sessionService.getEntityAuditLogsService).toHaveBeenCalledWith("Student", "student-1", 100);
    });

    it("should throw error when entity is missing", async () => {
      mockReq.params = { entity_id: "student-1" };
      mockReq.query = {};

      await getEntityAuditLogsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toBe("Entity and entity_id are required");
    });

    it("should throw error when entity_id is missing", async () => {
      mockReq.params = { entity: "Student" };
      mockReq.query = {};

      await getEntityAuditLogsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toBe("Entity and entity_id are required");
    });

    it("should throw error when limit is invalid (less than 1)", async () => {
      mockReq.params = { entity: "Student", entity_id: "student-1" };
      mockReq.query = { limit: "0" };

      await getEntityAuditLogsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toBe("Limit must be a number between 1 and 1000");
    });

    it("should throw error when limit is invalid (greater than 1000)", async () => {
      mockReq.params = { entity: "Student", entity_id: "student-1" };
      mockReq.query = { limit: "1500" };

      await getEntityAuditLogsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toBe("Limit must be a number between 1 and 1000");
    });

    it("should throw error when limit is not a number", async () => {
      mockReq.params = { entity: "Student", entity_id: "student-1" };
      mockReq.query = { limit: "abc" };

      await getEntityAuditLogsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toBe("Limit must be a number between 1 and 1000");
    });
  });

  describe("getAccountAuditLogsController", () => {
    const mockAccountLogs = [
      {
        id: "log-1",
        account_id: "account-1",
        action: "LOGIN",
        created_at: new Date(),
      },
      {
        id: "log-2",
        account_id: "account-1",
        action: "UPDATE_PROFILE",
        created_at: new Date(),
      },
    ];

    it("should get account audit logs successfully", async () => {
      mockReq.params = { account_id: "account-1" };
      mockReq.query = { limit: "50" };
      sessionService.getAuditLogsService.mockResolvedValue(mockAccountLogs);

      await getAccountAuditLogsController(mockReq, mockRes, mockNext);

      expect(sessionService.getAuditLogsService).toHaveBeenCalledWith("account-1", 50);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Account audit logs retrieved successfully",
        data: {
          account_id: "account-1",
          total: 2,
          logs: mockAccountLogs,
        },
      });
    });

    it("should use default limit when not provided", async () => {
      mockReq.params = { account_id: "account-1" };
      mockReq.query = {};
      sessionService.getAuditLogsService.mockResolvedValue(mockAccountLogs);

      await getAccountAuditLogsController(mockReq, mockRes, mockNext);

      expect(sessionService.getAuditLogsService).toHaveBeenCalledWith("account-1", 100);
    });

    it("should throw error when account_id is missing", async () => {
      mockReq.params = {};
      mockReq.query = {};

      await getAccountAuditLogsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toBe("Account ID is required");
    });

    it("should throw error when limit is invalid", async () => {
      mockReq.params = { account_id: "account-1" };
      mockReq.query = { limit: "-1" };

      await getAccountAuditLogsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toBe("Limit must be a number between 1 and 1000");
    });
  });

  describe("getLessonHistoryController", () => {
    const mockAttendances = [
      {
        id: "att-1",
        student: { first_name: "John", last_name: "Doe" },
      },
      {
        id: "att-2",
        student: { first_name: "Jane", last_name: "Smith" },
      },
    ];

    const mockLessonLogs = [
      {
        id: "log-1",
        entity: "Lesson",
        entity_id: "lesson-1",
        action: "CREATE",
        created_at: new Date(),
        account: {
          id: "account-1",
          email: "instructor@example.com",
          entity_type: "Instructor",
          entity_id: "instructor-1",
          User: { first_name: "Instructor", last_name: "User", middle_name: null },
        },
      },
      {
        id: "log-2",
        entity: "LessonAttendance",
        entity_id: "att-1",
        action: "UPDATE",
        created_at: new Date(),
        account: {
          id: "account-1",
          email: "instructor@example.com",
          entity_type: "Instructor",
          entity_id: "instructor-1",
          User: { first_name: "Instructor", last_name: "User", middle_name: null },
        },
      },
    ];

    it("should get lesson history successfully", async () => {
      mockReq.params = { lesson_id: "lesson-1" };
      mockReq.query = { limit: "50" };

      prisma.default.lessonAttendance.findMany.mockResolvedValue(mockAttendances);
      prisma.default.auditLog.findMany.mockResolvedValue(mockLessonLogs);

      await getLessonHistoryController(mockReq, mockRes, mockNext);

      expect(prisma.default.lessonAttendance.findMany).toHaveBeenCalledWith({
        where: { lesson_id: "lesson-1", deleted_at: null },
        select: { id: true, student: { select: { first_name: true, last_name: true } } },
      });

      expect(prisma.default.auditLog.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            { entity: "Lesson", entity_id: "lesson-1" },
            { entity: "LessonAttendance", entity_id: { in: ["att-1", "att-2"] } },
          ],
        },
        orderBy: { created_at: "desc" },
        take: 50,
        include: {
          account: {
            select: {
              id: true,
              email: true,
              entity_type: true,
              entity_id: true,
              User: {
                select: {
                  first_name: true,
                  last_name: true,
                  middle_name: true,
                },
              },
            },
          },
        },
      });

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Lesson history retrieved successfully",
        data: {
          lesson_id: "lesson-1",
          total: 2,
          logs: expect.arrayContaining([
            expect.objectContaining({ id: "log-1", entity: "Lesson" }),
            expect.objectContaining({ id: "log-2", entity: "LessonAttendance", student_name: "John Doe" }),
          ]),
        },
      });
    });

    it("should use default limit when not provided", async () => {
      mockReq.params = { lesson_id: "lesson-1" };
      mockReq.query = {};

      prisma.default.lessonAttendance.findMany.mockResolvedValue([]);
      prisma.default.auditLog.findMany.mockResolvedValue([]);

      await getLessonHistoryController(mockReq, mockRes, mockNext);

      expect(prisma.default.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 100,
        })
      );
    });

    it("should throw error when lesson_id is missing", async () => {
      mockReq.params = {};
      mockReq.query = {};

      await getLessonHistoryController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toBe("Lesson ID is required");
    });

    it("should throw error when limit is invalid", async () => {
      mockReq.params = { lesson_id: "lesson-1" };
      mockReq.query = { limit: "2000" };

      await getLessonHistoryController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toBe("Limit must be a number between 1 and 1000");
    });

    it("should handle lesson with no attendances", async () => {
      mockReq.params = { lesson_id: "lesson-1" };
      mockReq.query = {};

      prisma.default.lessonAttendance.findMany.mockResolvedValue([]);
      prisma.default.auditLog.findMany.mockResolvedValue([
        {
          id: "log-1",
          entity: "Lesson",
          entity_id: "lesson-1",
          action: "CREATE",
          created_at: new Date(),
          account: {
            id: "account-1",
            email: "instructor@example.com",
            entity_type: "Instructor",
            entity_id: "instructor-1",
            User: { first_name: "Instructor", last_name: "User", middle_name: null },
          },
        },
      ]);

      await getLessonHistoryController(mockReq, mockRes, mockNext);

      expect(prisma.default.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { entity: "Lesson", entity_id: "lesson-1" },
              { entity: "LessonAttendance", entity_id: { in: [] } },
            ],
          },
        })
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should enrich attendance logs with student names", async () => {
      mockReq.params = { lesson_id: "lesson-1" };
      mockReq.query = {};

      prisma.default.lessonAttendance.findMany.mockResolvedValue(mockAttendances);
      prisma.default.auditLog.findMany.mockResolvedValue([
        {
          id: "log-1",
          entity: "LessonAttendance",
          entity_id: "att-1",
          action: "UPDATE",
          created_at: new Date(),
          account: {
            id: "account-1",
            email: "instructor@example.com",
            entity_type: "Instructor",
            entity_id: "instructor-1",
            User: { first_name: "Instructor", last_name: "User", middle_name: null },
          },
        },
      ]);

      await getLessonHistoryController(mockReq, mockRes, mockNext);

      const response = mockRes.json.mock.calls[0][0];
      expect(response.data.logs[0].student_name).toBe("John Doe");
    });

    it("should handle attendance logs with unknown entity_id", async () => {
      mockReq.params = { lesson_id: "lesson-1" };
      mockReq.query = {};

      prisma.default.lessonAttendance.findMany.mockResolvedValue(mockAttendances);
      prisma.default.auditLog.findMany.mockResolvedValue([
        {
          id: "log-1",
          entity: "LessonAttendance",
          entity_id: "att-unknown",
          action: "UPDATE",
          created_at: new Date(),
          account: null,
        },
      ]);

      await getLessonHistoryController(mockReq, mockRes, mockNext);

      const response = mockRes.json.mock.calls[0][0];
      expect(response.data.logs[0].student_name).toBeNull();
    });
  });
});
