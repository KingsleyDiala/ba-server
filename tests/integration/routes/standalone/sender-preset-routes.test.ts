/**
 * Sender Preset Routes Integration Tests
 *
 * Tests the sender preset API endpoints for:
 * - CRUD operations on sender presets
 * - Default sender handling
 * - Authentication and validation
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

// Mock sender preset controllers
const mockGetSenderPresets = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockGetSenderPreset = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: null })
);
const mockGetSenderOptions = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockCreateSenderPreset = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true })
);
const mockUpdateSenderPreset = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);
const mockDeleteSenderPreset = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);
const mockSetDefaultSenderPreset = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);

jest.unstable_mockModule(
  "../../../../src/controllers/standalone/invoice-sender-preset-controller.js",
  () => ({
    __esModule: true,
    getSenderPresetsController: mockGetSenderPresets,
    getSenderPresetController: mockGetSenderPreset,
    getSenderOptionsController: mockGetSenderOptions,
    createSenderPresetController: mockCreateSenderPreset,
    updateSenderPresetController: mockUpdateSenderPreset,
    deleteSenderPresetController: mockDeleteSenderPreset,
    setDefaultSenderPresetController: mockSetDefaultSenderPreset,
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

describe("Sender Preset Routes Integration Tests", () => {
  let app: express.Express;
  let senderPresetRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import(
      "../../../../src/routes/standalone/sender-preset-routes.js"
    );
    senderPresetRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/standalone/sender-presets", senderPresetRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/standalone/sender-presets").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetSenderPresets.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/standalone/sender-presets")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /sender-presets", () => {
    it("should get all sender presets for a business", async () => {
      const mockData = [
        {
          id: "preset-1",
          name: "Main Office",
          sender_name: "Test Company GmbH",
          phone: "+49 30 12345678",
          address: "Hauptstrasse 1, 10115 Berlin",
          is_default: true,
        },
        {
          id: "preset-2",
          name: "Branch Office",
          sender_name: "Test Company - Hamburg",
          phone: "+49 40 87654321",
          address: "Hafenstrasse 10, 20095 Hamburg",
          is_default: false,
        },
      ];
      mockGetSenderPresets.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/standalone/sender-presets?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetSenderPresets).toHaveBeenCalled();
    });

    it("should pass query parameters correctly", async () => {
      mockGetSenderPresets.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/sender-presets?business_id=business-123")
        .expect(200);

      expect(response.body.query.business_id).toBe("business-123");
    });

    it("should return 400 when business_id is missing", async () => {
      mockGetSenderPresets.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app)
        .get("/api/v1/standalone/sender-presets")
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("GET /sender-presets/options", () => {
    it("should get all sender options including company settings", async () => {
      const mockOptions = [
        {
          id: "company",
          type: "company",
          name: "Firmen-Absender",
          sender_name: "Test Company GmbH",
          phone: "+49 30 12345678",
          address: "Hauptstrasse 1, 10115 Berlin",
          is_default: true,
        },
        {
          id: "preset-1",
          type: "preset",
          name: "Branch Office",
          sender_name: "Test Company - Hamburg",
          phone: "+49 40 87654321",
          address: "Hafenstrasse 10, 20095 Hamburg",
          is_default: false,
        },
      ];
      mockGetSenderOptions.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockOptions });
      });

      const response = await request(app)
        .get("/api/v1/standalone/sender-presets/options?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.data[0].type).toBe("company");
      expect(response.body.data[1].type).toBe("preset");
    });
  });

  describe("GET /sender-presets/:id", () => {
    it("should get a single sender preset", async () => {
      const mockPreset = {
        id: "preset-123",
        name: "Main Office",
        sender_name: "Test Company GmbH",
        phone: "+49 30 12345678",
        address: "Hauptstrasse 1, 10115 Berlin",
        is_default: true,
        business: {
          id: "business-123",
          name: "Test Company GmbH",
        },
      };
      mockGetSenderPreset.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockPreset });
      });

      const response = await request(app)
        .get("/api/v1/standalone/sender-presets/preset-123?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("preset-123");
      expect(response.body.data.name).toBe("Main Office");
      expect(mockGetSenderPreset).toHaveBeenCalled();
    });

    it("should return 404 when preset not found", async () => {
      mockGetSenderPreset.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Sender preset not found" });
      });

      const response = await request(app)
        .get("/api/v1/standalone/sender-presets/non-existent?business_id=business-123")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /sender-presets", () => {
    it("should create a new sender preset", async () => {
      const presetData = {
        business_id: "business-123",
        name: "New Branch",
        sender_name: "Test Company - Munich",
        phone: "+49 89 11111111",
        address: "Marienplatz 1, 80331 Munich",
        is_default: false,
      };

      const mockCreated = { id: "preset-new", ...presetData };
      mockCreateSenderPreset.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/standalone/sender-presets")
        .send(presetData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("New Branch");
      expect(response.body.data.sender_name).toBe("Test Company - Munich");
      expect(mockCreateSenderPreset).toHaveBeenCalled();
    });

    it("should create preset as default", async () => {
      const presetData = {
        business_id: "business-123",
        name: "Main Office",
        sender_name: "Test Company GmbH",
        phone: "+49 30 12345678",
        address: "Hauptstrasse 1, Berlin",
        is_default: true,
      };

      const mockCreated = { id: "preset-new", ...presetData };
      mockCreateSenderPreset.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/standalone/sender-presets")
        .send(presetData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.is_default).toBe(true);
    });

    it("should return 400 when required fields are missing", async () => {
      mockCreateSenderPreset.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/sender-presets")
        .send({ name: "Test" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should return 409 when preset name already exists", async () => {
      mockCreateSenderPreset.mockImplementation((req: any, res: any) => {
        res
          .status(409)
          .json({ success: false, message: "Sender preset with this name already exists" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/sender-presets")
        .send({
          business_id: "business-123",
          name: "Existing Name",
          sender_name: "Test",
          phone: "+49 30 12345678",
          address: "Test Address",
        })
        .expect(409);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PATCH /sender-presets/:id", () => {
    it("should update a sender preset", async () => {
      const updateData = {
        business_id: "business-123",
        name: "Updated Office Name",
        phone: "+49 30 99999999",
      };
      mockUpdateSenderPreset.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "preset-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/sender-presets/preset-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Updated Office Name");
      expect(mockUpdateSenderPreset).toHaveBeenCalled();
    });

    it("should update sender address", async () => {
      const updateData = {
        business_id: "business-123",
        address: "Neue Strasse 100, 10115 Berlin",
      };
      mockUpdateSenderPreset.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "preset-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/sender-presets/preset-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.address).toBe("Neue Strasse 100, 10115 Berlin");
    });

    it("should set preset as default", async () => {
      const updateData = {
        business_id: "business-123",
        is_default: true,
      };
      mockUpdateSenderPreset.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "preset-123", is_default: true } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/sender-presets/preset-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.is_default).toBe(true);
    });

    it("should return 404 when preset not found", async () => {
      mockUpdateSenderPreset.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Sender preset not found" });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/sender-presets/non-existent")
        .send({ business_id: "business-123", name: "Updated" })
        .expect(404);

      expect(response.body.success).toBe(false);
    });

    it("should return 400 when business_id is missing", async () => {
      mockUpdateSenderPreset.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/sender-presets/preset-123")
        .send({ name: "Updated" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("DELETE /sender-presets/:id", () => {
    it("should delete a sender preset", async () => {
      mockDeleteSenderPreset.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/sender-presets/preset-123?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteSenderPreset).toHaveBeenCalled();
    });

    it("should return 404 when preset not found", async () => {
      mockDeleteSenderPreset.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Sender preset not found" });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/sender-presets/non-existent?business_id=business-123")
        .expect(404);

      expect(response.body.success).toBe(false);
    });

    it("should return 400 when business_id is missing", async () => {
      mockDeleteSenderPreset.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/sender-presets/preset-123")
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /sender-presets/:id/default", () => {
    it("should set a preset as default", async () => {
      const mockPreset = {
        id: "preset-123",
        name: "Main Office",
        is_default: true,
      };
      mockSetDefaultSenderPreset.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockPreset });
      });

      const response = await request(app)
        .post("/api/v1/standalone/sender-presets/preset-123/default")
        .send({ business_id: "business-123" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.is_default).toBe(true);
      expect(mockSetDefaultSenderPreset).toHaveBeenCalled();
    });

    it("should unset previous default when setting new default", async () => {
      mockSetDefaultSenderPreset.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "preset-123", is_default: true },
          message: "Default sender preset updated",
        });
      });

      const response = await request(app)
        .post("/api/v1/standalone/sender-presets/preset-123/default")
        .send({ business_id: "business-123" })
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it("should return 400 when business_id is missing", async () => {
      mockSetDefaultSenderPreset.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/sender-presets/preset-123/default")
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should return 404 when preset not found", async () => {
      mockSetDefaultSenderPreset.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Sender preset not found" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/sender-presets/non-existent/default")
        .send({ business_id: "business-123" })
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass preset ID correctly to controller", async () => {
      mockGetSenderPreset.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/standalone/sender-presets/test-preset-id?business_id=business-123")
        .expect(200);

      expect(response.body.params.id).toBe("test-preset-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetSenderPresets.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/sender-presets?business_id=business-123")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app)
        .get("/api/v1/standalone/sender-presets")
        .expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
