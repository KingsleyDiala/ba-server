/**
 * Bank Account Preset Routes Integration Tests
 *
 * Tests the bank account preset API endpoints for:
 * - CRUD operations on bank account presets
 * - Permission-based access control
 * - Validation and error handling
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

// Mock bank account preset controllers
const mockGetBankAccountPresets = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockGetBankAccountPreset = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: null })
);
const mockGetBankAccountOptions = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockCreateBankAccountPreset = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true })
);
const mockUpdateBankAccountPreset = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);
const mockDeleteBankAccountPreset = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);
const mockSetDefaultBankAccountPreset = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);

jest.unstable_mockModule(
  "../../../../src/controllers/standalone/bank-account-preset-controller.js",
  () => ({
    __esModule: true,
    getBankAccountPresetsController: mockGetBankAccountPresets,
    getBankAccountPresetController: mockGetBankAccountPreset,
    getBankAccountOptionsController: mockGetBankAccountOptions,
    createBankAccountPresetController: mockCreateBankAccountPreset,
    updateBankAccountPresetController: mockUpdateBankAccountPreset,
    deleteBankAccountPresetController: mockDeleteBankAccountPreset,
    setDefaultBankAccountPresetController: mockSetDefaultBankAccountPreset,
  })
);

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn(() => (req: any, res: any, next: any) => next()),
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
  };
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
}));

describe("Bank Account Preset Routes Integration Tests", () => {
  let app: express.Express;
  let bankAccountPresetRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import(
      "../../../../src/routes/standalone/bank-account-preset-routes.js"
    );
    bankAccountPresetRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/standalone/bank-account-presets", bankAccountPresetRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/standalone/bank-account-presets").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetBankAccountPresets.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/standalone/bank-account-presets")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /bank-account-presets", () => {
    it("should get all bank account presets for a business", async () => {
      const mockData = [
        {
          id: "preset-1",
          name: "Business Account",
          bank_name: "Deutsche Bank",
          iban: "DE89370400440532013000",
          bic: "COBADEFFXXX",
          account_holder: "Test Company GmbH",
          is_default: true,
        },
        {
          id: "preset-2",
          name: "Savings Account",
          bank_name: "Commerzbank",
          iban: "DE91100000000123456789",
          bic: "DRESDEFFXXX",
          account_holder: "Test Company GmbH",
          is_default: false,
        },
      ];
      mockGetBankAccountPresets.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/standalone/bank-account-presets?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetBankAccountPresets).toHaveBeenCalled();
    });

    it("should pass query parameters correctly", async () => {
      mockGetBankAccountPresets.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/bank-account-presets?business_id=business-123")
        .expect(200);

      expect(response.body.query.business_id).toBe("business-123");
    });
  });

  describe("GET /bank-account-presets/options", () => {
    it("should get all bank account options including company settings", async () => {
      const mockOptions = [
        {
          id: "company",
          type: "company",
          name: "Firmen-Bankverbindung",
          bank_name: "Deutsche Bank",
          iban: "DE89370400440532013000",
          bic: "COBADEFFXXX",
          account_holder: "Test Company GmbH",
          is_default: true,
        },
        {
          id: "preset-1",
          type: "preset",
          name: "Alternate Account",
          bank_name: "Commerzbank",
          iban: "DE91100000000123456789",
          bic: "DRESDEFFXXX",
          account_holder: "Test Company GmbH",
          is_default: false,
        },
      ];
      mockGetBankAccountOptions.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockOptions });
      });

      const response = await request(app)
        .get("/api/v1/standalone/bank-account-presets/options?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.data[0].type).toBe("company");
      expect(response.body.data[1].type).toBe("preset");
    });
  });

  describe("GET /bank-account-presets/:id", () => {
    it("should get a single bank account preset", async () => {
      const mockPreset = {
        id: "preset-123",
        name: "Business Account",
        bank_name: "Deutsche Bank",
        iban: "DE89370400440532013000",
        bic: "COBADEFFXXX",
        account_holder: "Test Company GmbH",
        is_default: true,
        business: {
          id: "business-123",
          name: "Test Company GmbH",
        },
      };
      mockGetBankAccountPreset.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockPreset });
      });

      const response = await request(app)
        .get("/api/v1/standalone/bank-account-presets/preset-123?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("preset-123");
      expect(response.body.data.name).toBe("Business Account");
      expect(mockGetBankAccountPreset).toHaveBeenCalled();
    });

    it("should return 404 when preset not found", async () => {
      mockGetBankAccountPreset.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Bank account preset not found" });
      });

      const response = await request(app)
        .get("/api/v1/standalone/bank-account-presets/non-existent?business_id=business-123")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /bank-account-presets", () => {
    it("should create a new bank account preset", async () => {
      const presetData = {
        business_id: "business-123",
        name: "New Account",
        bank_name: "Sparkasse",
        iban: "DE12500105170648489890",
        bic: "INGDDEFFXXX",
        account_holder: "Test Company GmbH",
        is_default: false,
      };

      const mockCreated = { id: "preset-new", ...presetData };
      mockCreateBankAccountPreset.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/standalone/bank-account-presets")
        .send(presetData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("New Account");
      expect(response.body.data.bank_name).toBe("Sparkasse");
      expect(mockCreateBankAccountPreset).toHaveBeenCalled();
    });

    it("should return 400 when required fields are missing", async () => {
      mockCreateBankAccountPreset.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/bank-account-presets")
        .send({ name: "Test" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should return 409 when preset name already exists", async () => {
      mockCreateBankAccountPreset.mockImplementation((req: any, res: any) => {
        res
          .status(409)
          .json({ success: false, message: "Bank account preset with this name already exists" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/bank-account-presets")
        .send({
          business_id: "business-123",
          name: "Existing Name",
          bank_name: "Test Bank",
          iban: "DE89370400440532013000",
          account_holder: "Test",
        })
        .expect(409);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PATCH /bank-account-presets/:id", () => {
    it("should update a bank account preset", async () => {
      const updateData = {
        business_id: "business-123",
        name: "Updated Account Name",
        bank_name: "Updated Bank",
      };
      mockUpdateBankAccountPreset.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "preset-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/bank-account-presets/preset-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Updated Account Name");
      expect(mockUpdateBankAccountPreset).toHaveBeenCalled();
    });

    it("should set preset as default", async () => {
      const updateData = {
        business_id: "business-123",
        is_default: true,
      };
      mockUpdateBankAccountPreset.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "preset-123", is_default: true } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/bank-account-presets/preset-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.is_default).toBe(true);
    });

    it("should return 404 when preset not found", async () => {
      mockUpdateBankAccountPreset.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Bank account preset not found" });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/bank-account-presets/non-existent")
        .send({ business_id: "business-123", name: "Updated" })
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("DELETE /bank-account-presets/:id", () => {
    it("should delete a bank account preset", async () => {
      mockDeleteBankAccountPreset.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/bank-account-presets/preset-123?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteBankAccountPreset).toHaveBeenCalled();
    });

    it("should return 404 when preset not found", async () => {
      mockDeleteBankAccountPreset.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Bank account preset not found" });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/bank-account-presets/non-existent?business_id=business-123")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /bank-account-presets/:id/default", () => {
    it("should set a preset as default", async () => {
      const mockPreset = {
        id: "preset-123",
        name: "Business Account",
        is_default: true,
      };
      mockSetDefaultBankAccountPreset.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockPreset });
      });

      const response = await request(app)
        .post("/api/v1/standalone/bank-account-presets/preset-123/default")
        .send({ business_id: "business-123" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.is_default).toBe(true);
      expect(mockSetDefaultBankAccountPreset).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockSetDefaultBankAccountPreset.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/bank-account-presets/preset-123/default")
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should return 404 when preset not found", async () => {
      mockSetDefaultBankAccountPreset.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Bank account preset not found" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/bank-account-presets/non-existent/default")
        .send({ business_id: "business-123" })
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass preset ID correctly to controller", async () => {
      mockGetBankAccountPreset.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/standalone/bank-account-presets/test-preset-id?business_id=business-123")
        .expect(200);

      expect(response.body.params.id).toBe("test-preset-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetBankAccountPresets.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/bank-account-presets?business_id=business-123")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app)
        .get("/api/v1/standalone/bank-account-presets")
        .expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
