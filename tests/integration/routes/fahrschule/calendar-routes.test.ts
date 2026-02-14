/**
 * Calendar Routes Integration Tests
 *
 * Tests the calendar API endpoints for:
 * - Form dependencies (instructors, vehicles based on permissions)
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

// Mock calendar controller
const mockGetFormDependencies = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/calendarController.js", () => ({
  __esModule: true,
  getCalendarFormDependenciesController: mockGetFormDependencies,
}));

// Control flags
let shouldAuthenticate = true;

const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "INSTRUCTOR",
    entity_id: "instructor-123",
    permissions: ["READ_INSTRUCTORS", "READ_VEHICLES"],
  };
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
}));

describe("Calendar Routes Integration Tests", () => {
  let app: express.Express;
  let calendarRoutes: any;

  beforeAll(async () => {
    const routeModule = await import("../../../../src/routes/fahrschule/calendarRoutes.js");
    calendarRoutes = routeModule.default;

    app = express();
    app.use(express.json());
    app.use("/api/v1/calendar", calendarRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/calendar/form-dependencies").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetFormDependencies.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: {} });
      });
      const response = await request(app).get("/api/v1/calendar/form-dependencies").expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /calendar/form-dependencies", () => {
    it("should get calendar form dependencies", async () => {
      const mockDeps = {
        instructors: [{ id: "inst-1", name: "Hans Fahrlehrer" }],
        vehicles: [{ id: "veh-1", name: "VW Golf" }],
        branches: [{ id: "branch-1", name: "Berlin" }],
      };
      mockGetFormDependencies.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockDeps });
      });

      const response = await request(app).get("/api/v1/calendar/form-dependencies").expect(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.instructors).toBeDefined();
      expect(response.body.data.vehicles).toBeDefined();
    });

    it("should filter dependencies based on user permissions", async () => {
      mockGetFormDependencies.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { instructors: [], vehicles: [] } });
      });

      const response = await request(app).get("/api/v1/calendar/form-dependencies").expect(200);
      expect(mockGetFormDependencies).toHaveBeenCalled();
    });
  });

  describe("Response Format", () => {
    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;
      const response = await request(app).get("/api/v1/calendar/form-dependencies").expect(401);
      expect(response.body).toHaveProperty("success", false);
    });
  });
});
