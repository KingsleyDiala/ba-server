/**
 * Lesson Rating Routes Integration Tests
 *
 * Tests the lesson rating API endpoints for:
 * - Creating ratings and feedback
 * - Skipping ratings (Later button)
 * - Getting instructor rating summaries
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

// Mock lesson rating controllers
const mockCreateRatingHandler = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true, data: {} })
);
const mockSkipRatingHandler = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockGetInstructorRatingSummaryHandler = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);

jest.unstable_mockModule(
  "../../../../src/controllers/fahrschule/lessonRatingController.js",
  () => ({
    __esModule: true,
    createRatingHandler: mockCreateRatingHandler,
    skipRatingHandler: mockSkipRatingHandler,
    getInstructorRatingSummaryHandler: mockGetInstructorRatingSummaryHandler,
  })
);

// Control flags for middleware behavior
let shouldAuthenticate = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "STUDENT",
    entity_id: "student-123",
    permissions: ["BOOK_LESSONS"],
  };
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
}));

describe("Lesson Rating Routes Integration Tests", () => {
  let app: express.Express;
  let lessonRatingRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import(
      "../../../../src/routes/fahrschule/lessonRatingRoutes.js"
    );
    lessonRatingRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/ratings", lessonRatingRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests to create rating", async () => {
      shouldAuthenticate = false;

      await request(app)
        .post("/api/v1/fahrschule/ratings")
        .send({ lesson_id: "lesson-123", rating: 5 })
        .expect(401);
    });

    it("should return 401 for unauthenticated requests to skip rating", async () => {
      shouldAuthenticate = false;

      await request(app)
        .post("/api/v1/fahrschule/ratings/skip")
        .send({ lesson_id: "lesson-123" })
        .expect(401);
    });

    it("should return 401 for unauthenticated requests to get instructor summary", async () => {
      shouldAuthenticate = false;

      await request(app)
        .get("/api/v1/fahrschule/ratings/instructors/instructor-123/summary")
        .expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockCreateRatingHandler.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: {} });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/ratings")
        .send({ lesson_id: "lesson-123", rating: 5 })
        .expect(201);

      expect(response.body.success).toBe(true);
    });
  });

  describe("POST /ratings", () => {
    it("should create a new rating", async () => {
      const ratingData = {
        lesson_id: "lesson-123",
        instructor_id: "instructor-456",
        rating: 5,
        feedback: "Great lesson, very helpful!",
      };
      const mockCreated = {
        id: "rating-new",
        ...ratingData,
        created_at: new Date().toISOString(),
      };
      mockCreateRatingHandler.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/ratings")
        .send(ratingData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.rating).toBe(5);
      expect(response.body.data.feedback).toBe("Great lesson, very helpful!");
      expect(mockCreateRatingHandler).toHaveBeenCalled();
    });

    it("should create rating with minimum fields", async () => {
      const ratingData = {
        lesson_id: "lesson-123",
        rating: 4,
      };
      mockCreateRatingHandler.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "rating-new", ...ratingData },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/ratings")
        .send(ratingData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.rating).toBe(4);
    });

    it("should pass rating data to controller", async () => {
      mockCreateRatingHandler.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, body: req.body });
      });

      const ratingData = {
        lesson_id: "lesson-123",
        rating: 3,
        feedback: "Average experience",
      };

      const response = await request(app)
        .post("/api/v1/fahrschule/ratings")
        .send(ratingData)
        .expect(201);

      expect(response.body.body.lesson_id).toBe("lesson-123");
      expect(response.body.body.rating).toBe(3);
      expect(response.body.body.feedback).toBe("Average experience");
    });
  });

  describe("POST /ratings/skip", () => {
    it("should skip a rating", async () => {
      const skipData = { lesson_id: "lesson-123" };
      mockSkipRatingHandler.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "rating-skip",
            lesson_id: "lesson-123",
            skipped_at: new Date().toISOString(),
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/ratings/skip")
        .send(skipData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.skipped_at).toBeDefined();
      expect(mockSkipRatingHandler).toHaveBeenCalled();
    });

    it("should pass lesson_id to skip handler", async () => {
      mockSkipRatingHandler.mockImplementation((req: any, res: any) => {
        res.json({ success: true, body: req.body });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/ratings/skip")
        .send({ lesson_id: "test-lesson-id" })
        .expect(200);

      expect(response.body.body.lesson_id).toBe("test-lesson-id");
    });
  });

  describe("GET /ratings/instructors/:instructorId/summary", () => {
    it("should get instructor rating summary", async () => {
      const mockSummary = {
        instructor_id: "instructor-123",
        average_rating: 4.5,
        total_ratings: 42,
        rating_distribution: {
          5: 25,
          4: 10,
          3: 5,
          2: 1,
          1: 1,
        },
      };
      mockGetInstructorRatingSummaryHandler.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockSummary });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/ratings/instructors/instructor-123/summary")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.average_rating).toBe(4.5);
      expect(response.body.data.total_ratings).toBe(42);
      expect(response.body.data.rating_distribution).toBeDefined();
      expect(mockGetInstructorRatingSummaryHandler).toHaveBeenCalled();
    });

    it("should pass instructorId parameter correctly", async () => {
      mockGetInstructorRatingSummaryHandler.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/ratings/instructors/test-instructor-id/summary")
        .expect(200);

      expect(response.body.params.instructorId).toBe("test-instructor-id");
    });

    it("should return summary with zero ratings for new instructor", async () => {
      const mockSummary = {
        instructor_id: "new-instructor",
        average_rating: 0,
        total_ratings: 0,
        rating_distribution: {
          5: 0,
          4: 0,
          3: 0,
          2: 0,
          1: 0,
        },
      };
      mockGetInstructorRatingSummaryHandler.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockSummary });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/ratings/instructors/new-instructor/summary")
        .expect(200);

      expect(response.body.data.average_rating).toBe(0);
      expect(response.body.data.total_ratings).toBe(0);
    });
  });

  describe("Rating Values", () => {
    it("should accept rating value of 1", async () => {
      mockCreateRatingHandler.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "rating-1", rating: 1 },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/ratings")
        .send({ lesson_id: "lesson-123", rating: 1 })
        .expect(201);

      expect(response.body.data.rating).toBe(1);
    });

    it("should accept rating value of 5", async () => {
      mockCreateRatingHandler.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "rating-5", rating: 5 },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/ratings")
        .send({ lesson_id: "lesson-123", rating: 5 })
        .expect(201);

      expect(response.body.data.rating).toBe(5);
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format for create", async () => {
      mockCreateRatingHandler.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "rating-123" },
          message: "Rating created successfully",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/ratings")
        .send({ lesson_id: "lesson-123", rating: 5 })
        .expect(201);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app)
        .post("/api/v1/fahrschule/ratings")
        .send({ lesson_id: "lesson-123", rating: 5 })
        .expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
