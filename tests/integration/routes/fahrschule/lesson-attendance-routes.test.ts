/**
 * Lesson Attendance Routes Integration Tests
 *
 * Tests the lesson attendance API endpoints for:
 * - Getting attendances for a lesson
 * - Getting single attendance records
 * - Updating attendance status
 * - Signing attendance with signatures
 * - Bulk updating attendances
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock express-fileupload
jest.unstable_mockModule("express-fileupload", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => {
    req.files = {};
    next();
  }),
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock lesson attendance controllers
const mockGetAttendancesByLesson = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockGetAttendance = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockUpdateAttendance = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockSignAttendance = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockBulkUpdateAttendances = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);

jest.unstable_mockModule(
  "../../../../src/controllers/fahrschule/lessonAttendanceController.js",
  () => ({
    __esModule: true,
    getAttendancesByLesson: mockGetAttendancesByLesson,
    getAttendance: mockGetAttendance,
    updateAttendance: mockUpdateAttendance,
    signAttendance: mockSignAttendance,
    bulkUpdateAttendances: mockBulkUpdateAttendances,
    bulkSignAttendances: jest.fn((req: any, res: any) =>
      res.json({ success: true, data: [] })
    ),
  })
);

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/lessonAttendanceValidationMiddleware.js",
  () => ({
    __esModule: true,
    updateAttendanceValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    signAttendanceValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    bulkUpdateAttendancesValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    bulkSignAttendancesValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Control flags for middleware behavior
let shouldAuthenticate = true;
let shouldAllowPermissions = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "INSTRUCTOR",
    entity_id: "instructor-123",
    permissions: ["READ_USERS", "TEACH_LESSONS", "BOOK_LESSONS", "UPDATE_STUDENTS"],
  };
  next();
});

const mockAuthorizeAccountPermissions = jest.fn(
  () => (req: any, res: any, next: any) => {
    if (!shouldAllowPermissions) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }
    next();
  }
);

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  authorizeAccountPermissions: mockAuthorizeAccountPermissions,
}));

describe("Lesson Attendance Routes Integration Tests", () => {
  let app: express.Express;
  let lessonAttendanceRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import(
      "../../../../src/routes/fahrschule/lessonAttendanceRoutes.js"
    );
    lessonAttendanceRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule", lessonAttendanceRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    shouldAllowPermissions = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests to get attendances", async () => {
      shouldAuthenticate = false;

      await request(app)
        .get("/api/v1/fahrschule/lessons/lesson-123/attendances")
        .expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetAttendancesByLesson.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/lessons/lesson-123/attendances")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /lessons/:lessonId/attendances", () => {
    it("should get all attendances for a lesson", async () => {
      const mockData = [
        {
          id: "attendance-1",
          student_id: "student-1",
          lesson_id: "lesson-123",
          status: "PRESENT",
          signed_at: null,
        },
        {
          id: "attendance-2",
          student_id: "student-2",
          lesson_id: "lesson-123",
          status: "ABSENT",
          signed_at: null,
        },
      ];
      mockGetAttendancesByLesson.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/lessons/lesson-123/attendances")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetAttendancesByLesson).toHaveBeenCalled();
    });

    it("should return 403 without required permissions", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .get("/api/v1/fahrschule/lessons/lesson-123/attendances")
        .expect(403);
    });

    it("should pass lessonId parameter correctly", async () => {
      mockGetAttendancesByLesson.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/lessons/test-lesson-id/attendances")
        .expect(200);

      expect(response.body.params.lessonId).toBe("test-lesson-id");
    });
  });

  describe("PATCH /lessons/:lessonId/attendances/bulk", () => {
    it("should bulk update attendance statuses", async () => {
      const updateData = {
        attendances: [
          { id: "attendance-1", status: "PRESENT" },
          { id: "attendance-2", status: "ABSENT" },
        ],
      };
      const mockUpdated = [
        { id: "attendance-1", status: "PRESENT" },
        { id: "attendance-2", status: "ABSENT" },
      ];
      mockBulkUpdateAttendances.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockUpdated });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/lessons/lesson-123/attendances/bulk")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockBulkUpdateAttendances).toHaveBeenCalled();
    });

    it("should return 403 without TEACH_LESSONS or UPDATE_STUDENTS permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .patch("/api/v1/fahrschule/lessons/lesson-123/attendances/bulk")
        .send({ attendances: [] })
        .expect(403);
    });
  });

  describe("GET /attendances/:attendanceId", () => {
    it("should get a single attendance record", async () => {
      const mockAttendance = {
        id: "attendance-123",
        student_id: "student-1",
        lesson_id: "lesson-1",
        status: "PRESENT",
        notes: "Good performance",
        signed_at: "2024-01-15T10:00:00Z",
        signature_url: "https://s3.example.com/signatures/attendance-123.png",
      };
      mockGetAttendance.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockAttendance });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/attendances/attendance-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("attendance-123");
      expect(response.body.data.status).toBe("PRESENT");
      expect(mockGetAttendance).toHaveBeenCalled();
    });

    it("should return 403 without required permissions", async () => {
      shouldAllowPermissions = false;

      await request(app).get("/api/v1/fahrschule/attendances/attendance-123").expect(403);
    });

    it("should pass attendanceId parameter correctly", async () => {
      mockGetAttendance.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/attendances/test-attendance-id")
        .expect(200);

      expect(response.body.params.attendanceId).toBe("test-attendance-id");
    });
  });

  describe("PATCH /attendances/:attendanceId", () => {
    it("should update attendance status", async () => {
      const updateData = { status: "EXCUSED", notes: "Sick leave" };
      mockUpdateAttendance.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "attendance-123", ...updateData },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/attendances/attendance-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("EXCUSED");
      expect(response.body.data.notes).toBe("Sick leave");
      expect(mockUpdateAttendance).toHaveBeenCalled();
    });

    it("should update attendance with signature", async () => {
      const updateData = {
        status: "PRESENT",
        signed_at: new Date().toISOString(),
      };
      mockUpdateAttendance.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "attendance-123",
            ...updateData,
            signature_url: "https://s3.example.com/signatures/new.png",
          },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/attendances/attendance-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.signed_at).toBeDefined();
      expect(response.body.data.signature_url).toBeDefined();
    });

    it("should return 403 without TEACH_LESSONS or UPDATE_STUDENTS permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .patch("/api/v1/fahrschule/attendances/attendance-123")
        .send({ status: "PRESENT" })
        .expect(403);
    });
  });

  describe("POST /attendances/:attendanceId/sign", () => {
    it("should sign attendance with signature file", async () => {
      mockSignAttendance.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "attendance-123",
            status: "PRESENT",
            signed_at: new Date().toISOString(),
            signature_url: "https://s3.example.com/signatures/attendance-123.png",
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/attendances/attendance-123/sign")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.signed_at).toBeDefined();
      expect(response.body.data.signature_url).toBeDefined();
      expect(mockSignAttendance).toHaveBeenCalled();
    });

    it("should return 403 without TEACH_LESSONS or UPDATE_STUDENTS permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .post("/api/v1/fahrschule/attendances/attendance-123/sign")
        .expect(403);
    });

    it("should pass attendanceId parameter correctly", async () => {
      mockSignAttendance.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/attendances/test-sign-id/sign")
        .expect(200);

      expect(response.body.params.attendanceId).toBe("test-sign-id");
    });
  });

  describe("Attendance Status Values", () => {
    it("should support PRESENT status", async () => {
      mockUpdateAttendance.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "attendance-123", status: "PRESENT" },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/attendances/attendance-123")
        .send({ status: "PRESENT" })
        .expect(200);

      expect(response.body.data.status).toBe("PRESENT");
    });

    it("should support ABSENT status", async () => {
      mockUpdateAttendance.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "attendance-123", status: "ABSENT" },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/attendances/attendance-123")
        .send({ status: "ABSENT" })
        .expect(200);

      expect(response.body.data.status).toBe("ABSENT");
    });

    it("should support EXCUSED status", async () => {
      mockUpdateAttendance.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "attendance-123", status: "EXCUSED" },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/attendances/attendance-123")
        .send({ status: "EXCUSED" })
        .expect(200);

      expect(response.body.data.status).toBe("EXCUSED");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetAttendancesByLesson.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/lessons/lesson-123/attendances")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app)
        .get("/api/v1/fahrschule/lessons/lesson-123/attendances")
        .expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
