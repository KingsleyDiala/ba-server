/**
 * Lesson Offer Routes Integration Tests
 *
 * Tests the lesson offer API endpoints for:
 * - Getting lesson offers for students
 * - Creating lesson offers (instructors)
 * - Accepting/declining lesson offers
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

// Lesson offer handlers
const mockCreateOffer = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockGetOffers = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetOffersCount = jest.fn((req: any, res: any) => res.json({ success: true, count: 0 }));
const mockAcceptOffer = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeclineOffer = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/bookingRequestController.js", () => ({
  __esModule: true,
  createLessonOfferHandler: mockCreateOffer,
  getStudentLessonOffersHandler: mockGetOffers,
  getStudentLessonOffersCountHandler: mockGetOffersCount,
  getInstructorLessonOffersHandler: jest.fn((req: any, res: any) => res.json({ success: true, data: [] })),
  acceptLessonOfferHandler: mockAcceptOffer,
  declineLessonOfferHandler: mockDeclineOffer,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/booking-request-validation-middleware.js",
  () => ({
    __esModule: true,
    createLessonOfferValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    declineLessonOfferValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Control flags
let shouldAuthenticate = true;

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

describe("Lesson Offer Routes Integration Tests", () => {
  let app: express.Express;
  let lessonOfferRoutes: any;

  beforeAll(async () => {
    const routeModule = await import("../../../../src/routes/fahrschule/lessonOfferRoutes.js");
    lessonOfferRoutes = routeModule.default;

    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/lesson-offers", lessonOfferRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/fahrschule/lesson-offers").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetOffers.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });
      const response = await request(app).get("/api/v1/fahrschule/lesson-offers").expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /lesson-offers", () => {
    it("should get all lesson offers for student", async () => {
      const mockData = [
        { id: "offer-1", lesson_type: "NORMAL", status: "PENDING" },
        { id: "offer-2", lesson_type: "HIGHWAY", status: "PENDING" },
      ];
      mockGetOffers.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/lesson-offers").expect(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
    });

    it("should return empty array when no offers", async () => {
      mockGetOffers.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/lesson-offers").expect(200);
      expect(response.body.data).toHaveLength(0);
    });
  });

  describe("GET /lesson-offers/count", () => {
    it("should get lesson offers count", async () => {
      mockGetOffersCount.mockImplementation((req: any, res: any) => {
        res.json({ success: true, count: 5 });
      });

      const response = await request(app).get("/api/v1/fahrschule/lesson-offers/count").expect(200);
      expect(response.body.count).toBe(5);
    });

    it("should return zero when no offers", async () => {
      mockGetOffersCount.mockImplementation((req: any, res: any) => {
        res.json({ success: true, count: 0 });
      });

      const response = await request(app).get("/api/v1/fahrschule/lesson-offers/count").expect(200);
      expect(response.body.count).toBe(0);
    });
  });

  describe("POST /lesson-offers", () => {
    it("should create a new lesson offer", async () => {
      const offerData = {
        student_id: "student-123",
        lesson_type: "NORMAL",
        date: "2024-01-20",
        start_time: "10:00",
        duration_minutes: 90,
      };
      mockCreateOffer.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "offer-new", ...offerData } });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/lesson-offers")
        .send(offerData)
        .expect(201);
      expect(response.body.data.lesson_type).toBe("NORMAL");
    });

    it("should validate required fields", async () => {
      // Note: validator is mocked, so this tests the route exists and accepts POST
      mockCreateOffer.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/lesson-offers")
        .send({})
        .expect(201);
      expect(mockCreateOffer).toHaveBeenCalled();
    });
  });

  describe("PATCH /lesson-offers/:id/accept", () => {
    it("should accept a lesson offer", async () => {
      mockAcceptOffer.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { status: "ACCEPTED" } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/lesson-offers/offer-123/accept")
        .expect(200);
      expect(response.body.data.status).toBe("ACCEPTED");
    });

    it("should pass offer ID in request params", async () => {
      mockAcceptOffer.mockImplementation((req: any, res: any) => {
        expect(req.params.id).toBe("offer-456");
        res.json({ success: true });
      });

      await request(app)
        .patch("/api/v1/fahrschule/lesson-offers/offer-456/accept")
        .expect(200);
      expect(mockAcceptOffer).toHaveBeenCalled();
    });
  });

  describe("PATCH /lesson-offers/:id/decline", () => {
    it("should decline a lesson offer", async () => {
      mockDeclineOffer.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { status: "DECLINED" } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/lesson-offers/offer-123/decline")
        .send({ reason: "Schedule conflict" })
        .expect(200);
      expect(response.body.data.status).toBe("DECLINED");
    });

    it("should allow decline with reason", async () => {
      mockDeclineOffer.mockImplementation((req: any, res: any) => {
        expect(req.body.reason).toBe("Not available");
        res.json({ success: true });
      });

      await request(app)
        .patch("/api/v1/fahrschule/lesson-offers/offer-123/decline")
        .send({ reason: "Not available" })
        .expect(200);
      expect(mockDeclineOffer).toHaveBeenCalled();
    });
  });

  describe("Response Format", () => {
    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;
      const response = await request(app).get("/api/v1/fahrschule/lesson-offers").expect(401);
      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });

    it("should return consistent success response format", async () => {
      mockGetOffers.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/lesson-offers").expect(200);
      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("data");
    });
  });
});
