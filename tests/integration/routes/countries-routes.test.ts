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

// Mock countries controller
jest.unstable_mockModule("../../../src/controllers/countries.js", () => ({
  __esModule: true,
  getAllCountriesController: jest.fn((req: any, res: any) =>
    res.status(200).json([
      {
        translations: { deu: { common: "Deutschland" }, eng: { common: "Germany" } },
        flags: { png: "https://flagcdn.com/de.png" },
      },
      {
        translations: { deu: { common: "Frankreich" }, eng: { common: "France" } },
        flags: { png: "https://flagcdn.com/fr.png" },
      },
    ])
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
const countriesController = (await import("../../../src/controllers/countries.js")) as any;
const authMiddleware = (await import(
  "../../../src/middleware/account-auth-middleware.js"
)) as any;

// Import router
const countriesRouter = await import("../../../src/routes/countries.js");

describe("Countries Routes Tests", () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use("/api/v1/countries", countriesRouter.default);
  });

  describe("Route Structure", () => {
    describe("GET /api/v1/countries", () => {
      it("should route to getAllCountriesController", async () => {
        const response = await request(app).get("/api/v1/countries").expect(200);

        expect(countriesController.getAllCountriesController).toHaveBeenCalledTimes(1);
        expect(Array.isArray(response.body)).toBe(true);
      });

      it("should return list of countries with translations and flags", async () => {
        const response = await request(app).get("/api/v1/countries").expect(200);

        expect(response.body.length).toBe(2);
        expect(response.body[0]).toHaveProperty("translations");
        expect(response.body[0]).toHaveProperty("flags");
        expect(response.body[0].translations.deu.common).toBe("Deutschland");
      });

      it("should require authentication", async () => {
        jest.clearAllMocks();
        await request(app).get("/api/v1/countries");

        expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("Middleware Application", () => {
    it("should apply authentication middleware", async () => {
      jest.clearAllMocks();
      await request(app).get("/api/v1/countries");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(1);
    });

    it("should pass account info to controller", async () => {
      await request(app).get("/api/v1/countries");

      const call = countriesController.getAllCountriesController.mock.calls[0];
      expect(call[0].account).toEqual({ id: "account-1" });
    });
  });

  describe("HTTP Methods", () => {
    it("should accept GET requests", async () => {
      await request(app).get("/api/v1/countries").expect(200);
    });

    it("should reject POST requests", async () => {
      await request(app).post("/api/v1/countries").send({}).expect(404);
    });

    it("should reject PUT requests", async () => {
      await request(app).put("/api/v1/countries").send({}).expect(404);
    });

    it("should reject DELETE requests", async () => {
      await request(app).delete("/api/v1/countries").expect(404);
    });
  });

  describe("Response Format", () => {
    it("should return JSON response", async () => {
      const response = await request(app).get("/api/v1/countries").expect(200);

      expect(response.headers["content-type"]).toMatch(/json/);
    });

    it("should return array of countries", async () => {
      const response = await request(app).get("/api/v1/countries").expect(200);

      expect(Array.isArray(response.body)).toBe(true);
    });

    it("should return countries with German translations", async () => {
      const response = await request(app).get("/api/v1/countries").expect(200);

      response.body.forEach((country: any) => {
        expect(country.translations).toHaveProperty("deu");
        expect(country.translations.deu).toHaveProperty("common");
      });
    });

    it("should return countries with English translations", async () => {
      const response = await request(app).get("/api/v1/countries").expect(200);

      response.body.forEach((country: any) => {
        expect(country.translations).toHaveProperty("eng");
        expect(country.translations.eng).toHaveProperty("common");
      });
    });

    it("should return countries with flag images", async () => {
      const response = await request(app).get("/api/v1/countries").expect(200);

      response.body.forEach((country: any) => {
        expect(country.flags).toHaveProperty("png");
      });
    });
  });
});
