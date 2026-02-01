import { jest } from "@jest/globals";
import request from "supertest";
import express from "express";

// Import the router directly since it doesn't have any mocked dependencies
const healthRouter = await import("../../../src/routes/health-routes.js");

describe("Health Routes Integration Tests", () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use("/api/v1/health", healthRouter.default);
  });

  describe("GET /api/v1/health", () => {
    it("should return healthy status", async () => {
      const response = await request(app).get("/api/v1/health").expect(200);

      expect(response.body).toEqual({
        success: true,
        message: "Service is healthy",
        data: {
          status: "healthy",
          timestamp: expect.any(String),
          version: "1.0.0",
        },
      });
    });

    it("should return valid ISO timestamp", async () => {
      const response = await request(app).get("/api/v1/health").expect(200);

      const timestamp = new Date(response.body.data.timestamp);
      expect(timestamp).toBeInstanceOf(Date);
      expect(isNaN(timestamp.getTime())).toBe(false);
    });

    it("should return consistent response structure", async () => {
      const responses = await Promise.all([
        request(app).get("/api/v1/health"),
        request(app).get("/api/v1/health"),
        request(app).get("/api/v1/health"),
      ]);

      responses.forEach(response => {
        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty("success", true);
        expect(response.body).toHaveProperty("message", "Service is healthy");
        expect(response.body.data).toHaveProperty("status", "healthy");
        expect(response.body.data).toHaveProperty("version", "1.0.0");
        expect(response.body.data).toHaveProperty("timestamp");
      });
    });

    it("should handle multiple concurrent requests", async () => {
      const concurrentRequests = 10;
      const requests = Array(concurrentRequests)
        .fill(null)
        .map(() => request(app).get("/api/v1/health"));

      const responses = await Promise.all(requests);

      responses.forEach(response => {
        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
      });
    });

    it("should not accept other HTTP methods", async () => {
      await request(app).post("/api/v1/health").expect(404);
      await request(app).put("/api/v1/health").expect(404);
      await request(app).delete("/api/v1/health").expect(404);
      await request(app).patch("/api/v1/health").expect(404);
    });

    it("should have Content-Type as application/json", async () => {
      const response = await request(app).get("/api/v1/health").expect(200);

      expect(response.headers["content-type"]).toMatch(/application\/json/);
    });

    it("should return timestamp close to current time", async () => {
      const before = new Date();
      const response = await request(app).get("/api/v1/health").expect(200);
      const after = new Date();

      const responseTime = new Date(response.body.data.timestamp);
      expect(responseTime.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(responseTime.getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });
});
