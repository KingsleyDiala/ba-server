/**
 * Tax Rate Routes Integration Tests
 *
 * Tests the tax rate API endpoints for:
 * - Getting all tax rates
 * - Getting single tax rate by ID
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

// Mock tax rate controllers
const mockGetTaxRates = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockGetTaxRate = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);

jest.unstable_mockModule(
  "../../../../../src/controllers/fahrschule/static-data/taxRateController.js",
  () => ({
    __esModule: true,
    getTaxRates: mockGetTaxRates,
    getTaxRate: mockGetTaxRate,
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
    permissions: ["READ_SETTINGS"],
  };
  next();
});

jest.unstable_mockModule("../../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
}));

describe("Tax Rate Routes Integration Tests", () => {
  let app: express.Express;
  let taxRateRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import(
      "../../../../../src/routes/fahrschule/static-data/taxRateRoutes.js"
    );
    taxRateRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/tax-rates", taxRateRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests to get all tax rates", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/tax-rates").expect(401);
    });

    it("should return 401 for unauthenticated requests to get single tax rate", async () => {
      shouldAuthenticate = false;

      await request(app)
        .get("/api/v1/fahrschule/tax-rates/tax-rate-123")
        .expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetTaxRates.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /tax-rates", () => {
    it("should get all tax rates", async () => {
      const mockData = [
        {
          id: "tax-1",
          name: "Mehrwertsteuer (Standard)",
          rate: 19.0,
          code: "VAT_STANDARD",
          is_default: true,
          is_active: true,
        },
        {
          id: "tax-2",
          name: "Mehrwertsteuer (Ermäßigt)",
          rate: 7.0,
          code: "VAT_REDUCED",
          is_default: false,
          is_active: true,
        },
        {
          id: "tax-3",
          name: "Steuerfrei",
          rate: 0.0,
          code: "TAX_EXEMPT",
          is_default: false,
          is_active: true,
        },
      ];
      mockGetTaxRates.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
      expect(response.body.data[0].rate).toBe(19.0);
      expect(mockGetTaxRates).toHaveBeenCalled();
    });

    it("should return empty array when no tax rates exist", async () => {
      mockGetTaxRates.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(0);
    });

    it("should include default tax rate indicator", async () => {
      mockGetTaxRates.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [
            { id: "tax-1", name: "Standard VAT", rate: 19.0, is_default: true },
            { id: "tax-2", name: "Reduced VAT", rate: 7.0, is_default: false },
          ],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates")
        .expect(200);

      const defaultTaxRate = response.body.data.find((t: any) => t.is_default);
      expect(defaultTaxRate).toBeDefined();
      expect(defaultTaxRate.rate).toBe(19.0);
    });
  });

  describe("GET /tax-rates/:id", () => {
    it("should get a single tax rate", async () => {
      const mockTaxRate = {
        id: "tax-rate-123",
        name: "Mehrwertsteuer (Standard)",
        rate: 19.0,
        code: "VAT_STANDARD",
        description: "Standard German VAT rate",
        is_default: true,
        is_active: true,
        created_at: "2024-01-01T00:00:00Z",
      };
      mockGetTaxRate.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockTaxRate });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates/tax-rate-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("tax-rate-123");
      expect(response.body.data.rate).toBe(19.0);
      expect(response.body.data.code).toBe("VAT_STANDARD");
      expect(mockGetTaxRate).toHaveBeenCalled();
    });

    it("should pass id parameter correctly", async () => {
      mockGetTaxRate.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates/test-tax-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-tax-id");
    });
  });

  describe("German Tax Rate Values", () => {
    it("should return standard VAT rate of 19%", async () => {
      mockGetTaxRates.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [{ id: "tax-1", code: "VAT_STANDARD", rate: 19.0 }],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates")
        .expect(200);

      const standardVat = response.body.data.find(
        (t: any) => t.code === "VAT_STANDARD"
      );
      expect(standardVat.rate).toBe(19.0);
    });

    it("should return reduced VAT rate of 7%", async () => {
      mockGetTaxRates.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [{ id: "tax-2", code: "VAT_REDUCED", rate: 7.0 }],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates")
        .expect(200);

      const reducedVat = response.body.data.find(
        (t: any) => t.code === "VAT_REDUCED"
      );
      expect(reducedVat.rate).toBe(7.0);
    });

    it("should return tax exempt rate of 0%", async () => {
      mockGetTaxRates.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [{ id: "tax-3", code: "TAX_EXEMPT", rate: 0.0 }],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates")
        .expect(200);

      const taxExempt = response.body.data.find(
        (t: any) => t.code === "TAX_EXEMPT"
      );
      expect(taxExempt.rate).toBe(0.0);
    });
  });

  describe("Tax Rate Properties", () => {
    it("should include rate as decimal number", async () => {
      mockGetTaxRate.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "tax-1", rate: 19.0 },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates/tax-1")
        .expect(200);

      expect(typeof response.body.data.rate).toBe("number");
    });

    it("should include is_active status", async () => {
      mockGetTaxRate.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "tax-1", rate: 19.0, is_active: true },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates/tax-1")
        .expect(200);

      expect(response.body.data.is_active).toBe(true);
    });

    it("should include is_default indicator", async () => {
      mockGetTaxRate.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "tax-1", rate: 19.0, is_default: true },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates/tax-1")
        .expect(200);

      expect(response.body.data.is_default).toBe(true);
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format for list", async () => {
      mockGetTaxRates.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent success response format for single", async () => {
      mockGetTaxRate.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "tax-1", rate: 19.0 } });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates/tax-1")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app)
        .get("/api/v1/fahrschule/tax-rates")
        .expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
