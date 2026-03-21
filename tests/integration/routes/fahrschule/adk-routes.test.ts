/**
 * ADK Routes Integration Tests
 *
 * Tests the Ausbildungsdiagrammkarte (ADK) API endpoints for:
 * - Curriculum CRUD operations
 * - Topic rating creation, update, deletion
 * - Student progress retrieval
 * - Grundfahraufgaben checklist
 * - Settings retrieval
 * - Permission-based access control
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

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock ADK controllers
const mockGetCurriculum = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetTopic = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockCreateTopic = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockUpdateTopic = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteTopic = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockCreateRatings = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockGetAppointmentRatings = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockUpdateRating = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteRating = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetStudentProgress = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetStudentGrundfahraufgaben = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);
const mockGetSettings = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetStudentPdf = jest.fn((req: any, res: any) => {
  res.set("Content-Type", "application/pdf");
  res.set("Content-Disposition", "attachment; filename=adk.pdf");
  res.send(Buffer.from("PDF-CONTENT"));
});

jest.unstable_mockModule("../../../../src/controllers/fahrschule/adkController.js", () => ({
  __esModule: true,
  getCurriculum: mockGetCurriculum,
  getTopic: mockGetTopic,
  createTopic: mockCreateTopic,
  updateTopic: mockUpdateTopic,
  deleteTopic: mockDeleteTopic,
  createRatings: mockCreateRatings,
  getAppointmentRatings: mockGetAppointmentRatings,
  updateRating: mockUpdateRating,
  deleteRating: mockDeleteRating,
  getStudentProgress: mockGetStudentProgress,
  getStudentGrundfahraufgaben: mockGetStudentGrundfahraufgaben,
  getSettings: mockGetSettings,
  getStudentPdf: mockGetStudentPdf,
}));

// Control flags for middleware behavior
let shouldAuthenticate = true;
let shouldAllowPermissions = true;
let shouldAllowEntityOwner = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "INSTRUCTOR",
    entity_id: "instructor-123",
    permissions: ["MANAGE_SYSTEM", "TEACH_LESSONS", "READ_STUDENTS"],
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

const mockRequireEntityOwnerOrPermission = jest.fn(
  () => (req: any, res: any, next: any) => {
    if (!shouldAllowEntityOwner) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }
    next();
  }
);

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  authorizeAccountPermissions: mockAuthorizeAccountPermissions,
  requireEntityOwnerOrPermission: mockRequireEntityOwnerOrPermission,
}));

describe("ADK Routes Integration Tests", () => {
  let app: express.Express;

  beforeAll(async () => {
    const routeModule = await import("../../../../src/routes/fahrschule/adkRoutes.js");
    const adkRoutes = routeModule.default;

    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/adk", adkRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    shouldAllowPermissions = true;
    shouldAllowEntityOwner = true;
  });

  // ── Authentication ──
  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/adk/curriculum").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetCurriculum.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/adk/curriculum")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  // ── Settings ──
  describe("GET /settings", () => {
    it("should retrieve ADK settings", async () => {
      const mockSettingsData = {
        adk_enabled: true,
        adk_student_notes_visible: false,
        adk_prompt_after_completion: true,
      };
      mockGetSettings.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockSettingsData });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/adk/settings")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.adk_enabled).toBe(true);
      expect(response.body.data.adk_student_notes_visible).toBe(false);
      expect(response.body.data.adk_prompt_after_completion).toBe(true);
    });

    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/adk/settings").expect(401);
    });
  });

  // ── Curriculum ──
  describe("GET /curriculum", () => {
    it("should get all curriculum topics", async () => {
      const mockData = [
        {
          stage: "BASIC",
          topics: [
            { id: "topic-1", name_de: "Fahrzeugbedienung", topic_number: 1 },
            { id: "topic-2", name_de: "Lenkübungen", topic_number: 2 },
          ],
        },
        {
          stage: "INTERMEDIATE",
          topics: [{ id: "topic-3", name_de: "Vorfahrt", topic_number: 1 }],
        },
      ];
      mockGetCurriculum.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/adk/curriculum")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetCurriculum).toHaveBeenCalled();
    });

    it("should support filtering by class_id", async () => {
      mockGetCurriculum.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/adk/curriculum?class_id=class-B")
        .expect(200);

      expect(response.body.query.class_id).toBe("class-B");
    });
  });

  describe("GET /curriculum/:topicId", () => {
    it("should get a single topic", async () => {
      const mockTopic = {
        id: "550e8400-e29b-41d4-a716-446655440000",
        stage: "BASIC",
        topic_number: 1,
        name_de: "Fahrzeugbedienung",
        name_en: "Vehicle Operation",
        is_official: true,
        is_grundfahraufgabe: false,
      };
      mockGetTopic.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockTopic });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/adk/curriculum/550e8400-e29b-41d4-a716-446655440000")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("550e8400-e29b-41d4-a716-446655440000");
      expect(response.body.data.name_de).toBe("Fahrzeugbedienung");
    });

    it("should pass topicId param correctly", async () => {
      mockGetTopic.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/adk/curriculum/550e8400-e29b-41d4-a716-446655440001")
        .expect(200);

      expect(response.body.params.topicId).toBe("550e8400-e29b-41d4-a716-446655440001");
    });
  });

  describe("POST /curriculum", () => {
    it("should create a custom topic", async () => {
      const topicData = {
        stage: "BASIC",
        topic_number: 99,
        name_de: "Benutzerdefiniertes Thema",
        name_en: "Custom Topic",
        is_grundfahraufgabe: false,
        applicable_classes: ["B"],
      };
      mockCreateTopic.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "topic-new", ...topicData, is_official: false },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/adk/curriculum")
        .send(topicData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.is_official).toBe(false);
      expect(mockCreateTopic).toHaveBeenCalled();
    });

    it("should return 403 without MANAGE_SYSTEM permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .post("/api/v1/fahrschule/adk/curriculum")
        .send({ name_de: "Test" })
        .expect(403);
    });
  });

  describe("PATCH /curriculum/:topicId", () => {
    it("should update a custom topic", async () => {
      const updateData = { name_de: "Aktualisiertes Thema" };
      mockUpdateTopic.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "550e8400-e29b-41d4-a716-446655440000", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/adk/curriculum/550e8400-e29b-41d4-a716-446655440000")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name_de).toBe("Aktualisiertes Thema");
    });

    it("should return 403 without MANAGE_SYSTEM permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .patch("/api/v1/fahrschule/adk/curriculum/550e8400-e29b-41d4-a716-446655440000")
        .send({ name_de: "Test" })
        .expect(403);
    });
  });

  describe("DELETE /curriculum/:topicId", () => {
    it("should delete a custom topic", async () => {
      mockDeleteTopic.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Topic deleted" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/adk/curriculum/550e8400-e29b-41d4-a716-446655440000")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteTopic).toHaveBeenCalled();
    });

    it("should return 403 without MANAGE_SYSTEM permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .delete("/api/v1/fahrschule/adk/curriculum/550e8400-e29b-41d4-a716-446655440000")
        .expect(403);
    });
  });

  // ── Ratings ──
  describe("POST /appointments/:appointmentId/ratings", () => {
    it("should create batch ratings for an appointment", async () => {
      const ratingsData = {
        student_id: "550e8400-e29b-41d4-a716-446655440030",
        class_id: "550e8400-e29b-41d4-a716-446655440031",
        ratings: [
          { topic_id: "550e8400-e29b-41d4-a716-446655440032", rating: 4, note: "Gut gemacht" },
          { topic_id: "550e8400-e29b-41d4-a716-446655440033", rating: 3 },
          { topic_id: "550e8400-e29b-41d4-a716-446655440034", rating: 5, note: "Ausgezeichnet" },
        ],
      };
      mockCreateRatings.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { created: 3 },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/adk/appointments/550e8400-e29b-41d4-a716-446655440010/ratings")
        .send(ratingsData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.created).toBe(3);
      expect(mockCreateRatings).toHaveBeenCalled();
    });

    it("should pass appointmentId param correctly", async () => {
      mockCreateRatings.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, params: req.params });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/adk/appointments/550e8400-e29b-41d4-a716-446655440011/ratings")
        .send({
          student_id: "550e8400-e29b-41d4-a716-446655440030",
          class_id: "550e8400-e29b-41d4-a716-446655440031",
          ratings: [{ topic_id: "550e8400-e29b-41d4-a716-446655440032", rating: 3 }],
        })
        .expect(201);

      expect(response.body.params.appointmentId).toBe("550e8400-e29b-41d4-a716-446655440011");
    });

    it("should return 403 without TEACH_LESSONS permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .post("/api/v1/fahrschule/adk/appointments/550e8400-e29b-41d4-a716-446655440010/ratings")
        .send({
          student_id: "550e8400-e29b-41d4-a716-446655440030",
          class_id: "550e8400-e29b-41d4-a716-446655440031",
          ratings: [{ topic_id: "550e8400-e29b-41d4-a716-446655440032", rating: 4 }],
        })
        .expect(403);
    });
  });

  describe("GET /appointments/:appointmentId/ratings", () => {
    it("should get ratings for an appointment", async () => {
      const mockRatings = [
        { id: "rating-1", topic_id: "topic-1", rating: 4, note: "Good" },
        { id: "rating-2", topic_id: "topic-2", rating: 3, note: null },
      ];
      mockGetAppointmentRatings.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockRatings });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/adk/appointments/550e8400-e29b-41d4-a716-446655440010/ratings")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
    });

    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app)
        .get("/api/v1/fahrschule/adk/appointments/550e8400-e29b-41d4-a716-446655440010/ratings")
        .expect(401);
    });
  });

  describe("PATCH /ratings/:ratingId", () => {
    it("should update a rating", async () => {
      const updateData = { rating: 5, note: "Verbesserung!" };
      mockUpdateRating.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "550e8400-e29b-41d4-a716-446655440020", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/adk/ratings/550e8400-e29b-41d4-a716-446655440020")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.rating).toBe(5);
    });

    it("should pass ratingId param correctly", async () => {
      mockUpdateRating.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/adk/ratings/550e8400-e29b-41d4-a716-446655440021")
        .send({ rating: 3 })
        .expect(200);

      expect(response.body.params.ratingId).toBe("550e8400-e29b-41d4-a716-446655440021");
    });

    it("should return 403 without TEACH_LESSONS permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .patch("/api/v1/fahrschule/adk/ratings/550e8400-e29b-41d4-a716-446655440020")
        .send({ rating: 5 })
        .expect(403);
    });
  });

  describe("DELETE /ratings/:ratingId", () => {
    it("should delete a rating", async () => {
      mockDeleteRating.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Rating deleted" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/adk/ratings/550e8400-e29b-41d4-a716-446655440020")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteRating).toHaveBeenCalled();
    });

    it("should return 403 without TEACH_LESSONS permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .delete("/api/v1/fahrschule/adk/ratings/550e8400-e29b-41d4-a716-446655440020")
        .expect(403);
    });
  });

  // ── Student Progress ──
  describe("GET /students/:studentId/progress", () => {
    it("should get student ADK progress", async () => {
      const mockProgress = {
        studentId: "student-123",
        classId: "class-B",
        totalTopics: 33,
        totalTopicsPracticed: 15,
        overallAverageRating: 3.8,
        stages: [
          {
            stage: "BASIC",
            totalTopics: 8,
            completedTopics: 5,
            averageRating: 4.0,
            topics: [],
          },
        ],
      };
      mockGetStudentProgress.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockProgress });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/adk/students/student-123/progress?class_id=class-B")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.totalTopics).toBe(33);
      expect(response.body.data.totalTopicsPracticed).toBe(15);
      expect(response.body.data.overallAverageRating).toBe(3.8);
    });

    it("should pass studentId param correctly", async () => {
      mockGetStudentProgress.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/adk/students/test-student-id/progress?class_id=test-class")
        .expect(200);

      expect(response.body.params.studentId).toBe("test-student-id");
      expect(response.body.query.class_id).toBe("test-class");
    });

    it("should return 403 without READ_STUDENTS permission or entity ownership", async () => {
      shouldAllowEntityOwner = false;

      await request(app)
        .get("/api/v1/fahrschule/adk/students/student-123/progress")
        .expect(403);
    });

    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app)
        .get("/api/v1/fahrschule/adk/students/student-123/progress")
        .expect(401);
    });
  });

  describe("GET /students/:studentId/grundfahraufgaben", () => {
    it("should get Grundfahraufgaben checklist", async () => {
      const mockChecklist = {
        studentId: "student-123",
        classId: "class-B",
        topics: [
          {
            id: "gfa-1",
            nameDe: "Einparken längs",
            latestRating: 4,
            timesPracticed: 3,
            passed: true,
          },
          {
            id: "gfa-2",
            nameDe: "Notbremsung",
            latestRating: null,
            timesPracticed: 0,
            passed: false,
          },
        ],
        allPassed: false,
      };
      mockGetStudentGrundfahraufgaben.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockChecklist });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/adk/students/student-123/grundfahraufgaben?class_id=class-B")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.topics).toHaveLength(2);
      expect(response.body.data.allPassed).toBe(false);
    });

    it("should return 403 without READ_STUDENTS permission or entity ownership", async () => {
      shouldAllowEntityOwner = false;

      await request(app)
        .get("/api/v1/fahrschule/adk/students/student-123/grundfahraufgaben")
        .expect(403);
    });
  });

  // ── Response Format ──
  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetCurriculum.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/adk/curriculum")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format on 401", async () => {
      shouldAuthenticate = false;

      const response = await request(app)
        .get("/api/v1/fahrschule/adk/curriculum")
        .expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });

    it("should return consistent error response format on 403", async () => {
      shouldAllowPermissions = false;

      const response = await request(app)
        .post("/api/v1/fahrschule/adk/curriculum")
        .send({ name_de: "Test" })
        .expect(403);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  // ── PDF Generation ──
  describe("GET /students/:studentId/pdf", () => {
    it("should return PDF for authenticated user with access", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/adk/students/student-123/pdf?class_id=class-abc")
        .expect(200);

      expect(mockGetStudentPdf).toHaveBeenCalledTimes(1);
      expect(response.headers["content-type"]).toContain("application/pdf");
    });

    it("should return 401 when not authenticated", async () => {
      shouldAuthenticate = false;

      await request(app)
        .get("/api/v1/fahrschule/adk/students/student-123/pdf")
        .expect(401);
    });

    it("should return 403 when entity owner check fails", async () => {
      shouldAllowEntityOwner = false;

      await request(app)
        .get("/api/v1/fahrschule/adk/students/student-123/pdf")
        .expect(403);
    });
  });

  // ── Middleware Verification ──
  // Permission middleware is verified via 403 tests in each route group above.
  // authorizeAccountPermissions and requireEntityOwnerOrPermission are called
  // at route registration time (not per-request), so their call args can't be
  // asserted after clearAllMocks in beforeEach.
});
