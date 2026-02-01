/**
 * Price List Entry Types Routes Integration Tests
 *
 * Tests the price list entry types API endpoints for:
 * - Getting all price list entry types
 * - Getting single price list entry type by ID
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

// Mock price list entry types controllers
const mockGetPriceListEntryTypes = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockGetPriceListEntryType = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);

jest.unstable_mockModule(
  "../../../../../src/controllers/fahrschule/static-data/priceListEntryTypes.js",
  () => ({
    __esModule: true,
    getPriceListEntryTypes: mockGetPriceListEntryTypes,
    getPriceListEntryType: mockGetPriceListEntryType,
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
    entity_type: "ADMIN",
    entity_id: "admin-123",
    permissions: ["READ_PRICE_LISTS"],
  };
  next();
});

jest.unstable_mockModule("../../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
}));

describe("Price List Entry Types Routes Integration Tests", () => {
  let app: express.Express;
  let priceListEntryTypeRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import(
      "../../../../../src/routes/fahrschule/static-data/priceListEntryTypesRoutes.js"
    );
    priceListEntryTypeRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/price-list-entry-types", priceListEntryTypeRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests to get all entry types", async () => {
      shouldAuthenticate = false;

      await request(app)
        .get("/api/v1/fahrschule/price-list-entry-types")
        .expect(401);
    });

    it("should return 401 for unauthenticated requests to get single entry type", async () => {
      shouldAuthenticate = false;

      await request(app)
        .get("/api/v1/fahrschule/price-list-entry-types/type-123")
        .expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetPriceListEntryTypes.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/price-list-entry-types")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /price-list-entry-types", () => {
    it("should get all price list entry types", async () => {
      const mockData = [
        {
          id: "type-1",
          name: "Fahrstunde Standard",
          code: "LESSON_STANDARD",
          category: "LESSON",
          description: "Regular driving lesson (45 min)",
        },
        {
          id: "type-2",
          name: "Fahrstunde Autobahn",
          code: "LESSON_HIGHWAY",
          category: "LESSON",
          description: "Highway driving lesson",
        },
        {
          id: "type-3",
          name: "Theorieunterricht",
          code: "THEORY",
          category: "THEORY",
          description: "Theory class session",
        },
        {
          id: "type-4",
          name: "Grundgebühr",
          code: "BASE_FEE",
          category: "FEE",
          description: "Registration and administration fee",
        },
      ];
      mockGetPriceListEntryTypes.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/price-list-entry-types")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(4);
      expect(response.body.data[0].code).toBe("LESSON_STANDARD");
      expect(mockGetPriceListEntryTypes).toHaveBeenCalled();
    });

    it("should return empty array when no entry types exist", async () => {
      mockGetPriceListEntryTypes.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/price-list-entry-types")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(0);
    });
  });

  describe("GET /price-list-entry-types/:id", () => {
    it("should get a single price list entry type", async () => {
      const mockEntryType = {
        id: "type-123",
        name: "Fahrstunde Nacht",
        code: "LESSON_NIGHT",
        category: "LESSON",
        description: "Night driving lesson with special conditions",
        is_active: true,
        sort_order: 5,
      };
      mockGetPriceListEntryType.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockEntryType });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/price-list-entry-types/type-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("type-123");
      expect(response.body.data.code).toBe("LESSON_NIGHT");
      expect(response.body.data.category).toBe("LESSON");
      expect(mockGetPriceListEntryType).toHaveBeenCalled();
    });

    it("should pass id parameter correctly", async () => {
      mockGetPriceListEntryType.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/price-list-entry-types/test-entry-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-entry-id");
    });
  });

  describe("Entry Type Categories", () => {
    it("should return LESSON category types", async () => {
      mockGetPriceListEntryTypes.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [
            { id: "1", category: "LESSON", code: "LESSON_STANDARD" },
            { id: "2", category: "LESSON", code: "LESSON_HIGHWAY" },
          ],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/price-list-entry-types")
        .expect(200);

      const lessonTypes = response.body.data.filter(
        (t: any) => t.category === "LESSON"
      );
      expect(lessonTypes).toHaveLength(2);
    });

    it("should return THEORY category types", async () => {
      mockGetPriceListEntryTypes.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [{ id: "1", category: "THEORY", code: "THEORY_CLASS" }],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/price-list-entry-types")
        .expect(200);

      const theoryTypes = response.body.data.filter(
        (t: any) => t.category === "THEORY"
      );
      expect(theoryTypes).toHaveLength(1);
    });

    it("should return FEE category types", async () => {
      mockGetPriceListEntryTypes.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [
            { id: "1", category: "FEE", code: "BASE_FEE" },
            { id: "2", category: "FEE", code: "EXAM_FEE" },
          ],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/price-list-entry-types")
        .expect(200);

      const feeTypes = response.body.data.filter((t: any) => t.category === "FEE");
      expect(feeTypes).toHaveLength(2);
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format for list", async () => {
      mockGetPriceListEntryTypes.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/price-list-entry-types")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent success response format for single", async () => {
      mockGetPriceListEntryType.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "type-1" } });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/price-list-entry-types/type-1")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app)
        .get("/api/v1/fahrschule/price-list-entry-types")
        .expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
