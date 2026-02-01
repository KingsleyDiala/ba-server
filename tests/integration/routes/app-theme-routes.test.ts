import { jest } from "@jest/globals";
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
  default: jest.fn(fn => fn),
}));

// Mock app theme controller
jest.unstable_mockModule("../../../src/controllers/appThemeController.js", () => ({
  __esModule: true,
  getAppTheme: jest.fn((req: any, res: any) =>
    res.status(200).json({
      id: "theme-1",
      user_id: req.body.user_id,
      layout_type: "horizontal",
      controller: "getAppTheme",
    })
  ),
  updateAppTheme: jest.fn((req: any, res: any) =>
    res.status(200).json({
      id: "theme-1",
      ...req.body,
      controller: "updateAppTheme",
    })
  ),
}));

// Mock authentication middleware
jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    req.account = { id: "account-1" };
    req.user = { id: "account-1", email: "test@example.com" };
    next();
  }),
}));

// Import mocked modules
const appThemeController = (await import(
  "../../../src/controllers/appThemeController.js"
)) as any;
const authMiddleware = (await import(
  "../../../src/middleware/account-auth-middleware.js"
)) as any;

// Import router
const appThemeRouter = await import("../../../src/routes/appTheme.js");

describe("App Theme Routes Tests", () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use("/api/appTheme", appThemeRouter.default);
  });

  describe("Route Structure", () => {
    describe("GET /api/appTheme", () => {
      it("should route to getAppTheme controller", async () => {
        const response = await request(app)
          .get("/api/appTheme")
          .send({ user_id: "user-1" })
          .expect(200);

        expect(response.body.controller).toBe("getAppTheme");
        expect(appThemeController.getAppTheme).toHaveBeenCalledTimes(1);
      });

      it("should require authentication", async () => {
        jest.clearAllMocks();
        await request(app).get("/api/appTheme");

        expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(1);
      });

      it("should pass request body to controller", async () => {
        await request(app)
          .get("/api/appTheme")
          .send({ user_id: "user-123" })
          .expect(200);

        const call = appThemeController.getAppTheme.mock.calls[0];
        expect(call[0].body.user_id).toBe("user-123");
      });
    });

    describe("PUT /api/appTheme", () => {
      it("should route to updateAppTheme controller", async () => {
        const themeData = {
          user_id: "user-1",
          layout_type: "vertical",
          layout_color: "dark",
        };

        const response = await request(app)
          .put("/api/appTheme")
          .send(themeData)
          .expect(200);

        expect(response.body.controller).toBe("updateAppTheme");
        expect(appThemeController.updateAppTheme).toHaveBeenCalledTimes(1);
      });

      it("should require authentication", async () => {
        jest.clearAllMocks();
        await request(app).put("/api/appTheme").send({});

        expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(1);
      });

      it("should pass theme data in request body", async () => {
        const themeData = {
          user_id: "user-1",
          layout_type: "horizontal",
          layout_color: "light",
          layout_width: "fluid",
          menu_position: "fixed",
          sidebar_type: "default",
          sidebar_theme: "light",
          topbar_theme: "light",
        };

        await request(app).put("/api/appTheme").send(themeData).expect(200);

        const call = appThemeController.updateAppTheme.mock.calls[0];
        expect(call[0].body).toEqual(themeData);
      });
    });
  });

  describe("Middleware Application", () => {
    it("should apply authentication to GET route", async () => {
      jest.clearAllMocks();
      await request(app).get("/api/appTheme");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(1);
    });

    it("should apply authentication to PUT route", async () => {
      jest.clearAllMocks();
      await request(app).put("/api/appTheme").send({});

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(1);
    });
  });

  describe("HTTP Methods", () => {
    it("should accept GET requests", async () => {
      await request(app).get("/api/appTheme").expect(200);
    });

    it("should accept PUT requests", async () => {
      await request(app).put("/api/appTheme").send({}).expect(200);
    });

    it("should reject POST requests", async () => {
      await request(app).post("/api/appTheme").send({}).expect(404);
    });

    it("should reject DELETE requests", async () => {
      await request(app).delete("/api/appTheme").expect(404);
    });

    it("should reject PATCH requests", async () => {
      await request(app).patch("/api/appTheme").send({}).expect(404);
    });
  });

  describe("Response Handling", () => {
    it("should return JSON response for GET", async () => {
      const response = await request(app).get("/api/appTheme").expect(200);

      expect(response.headers["content-type"]).toMatch(/json/);
      expect(response.body).toHaveProperty("id");
      expect(response.body).toHaveProperty("layout_type");
    });

    it("should return JSON response for PUT", async () => {
      const response = await request(app)
        .put("/api/appTheme")
        .send({ user_id: "user-1" })
        .expect(200);

      expect(response.headers["content-type"]).toMatch(/json/);
      expect(response.body).toHaveProperty("id");
    });
  });
});
