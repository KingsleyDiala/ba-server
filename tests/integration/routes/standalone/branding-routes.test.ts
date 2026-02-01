/**
 * Branding Routes Integration Tests
 *
 * Tests the branding API endpoints for:
 * - Branding configuration CRUD
 * - Logo upload/removal
 * - Payment settings management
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

// Mock express-fileupload
jest.unstable_mockModule("express-fileupload", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock branding controllers
const mockGetBranding = jest.fn((req: any, res: any) => res.json({ success: true, data: null }));
const mockUpdateBranding = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockUploadLogo = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockRemoveLogo = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetPaymentSettings = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: null })
);
const mockUpdatePaymentSettings = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/standalone/branding-controller.js", () => ({
  __esModule: true,
  getBrandingController: mockGetBranding,
  updateBrandingController: mockUpdateBranding,
  uploadLogoController: mockUploadLogo,
  removeLogoController: mockRemoveLogo,
  getPaymentSettingsController: mockGetPaymentSettings,
  updatePaymentSettingsController: mockUpdatePaymentSettings,
}));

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

describe("Branding Routes Integration Tests", () => {
  let app: express.Express;
  let brandingRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/standalone/branding-routes.js");
    brandingRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/standalone/branding", brandingRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/standalone/branding").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetBranding.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: null });
      });

      const response = await request(app).get("/api/v1/standalone/branding").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /branding", () => {
    it("should get branding for a business", async () => {
      const mockBrandingData = {
        id: "branding-123",
        business_id: "business-123",
        primary_color: "#1a73e8",
        secondary_color: "#4285f4",
        accent_color: "#ea4335",
        logo_url: "https://s3.amazonaws.com/logos/logo.png",
        invoice_header_text: "Custom Invoice Header",
        invoice_footer_text: "Thank you for your business!",
        invoice_terms_text: "Payment due within 30 days",
        invoice_payment_instructions: "Please use the provided IBAN",
        email_signature: "Best regards,\nThe Team",
      };
      mockGetBranding.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockBrandingData });
      });

      const response = await request(app)
        .get("/api/v1/standalone/branding?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.primary_color).toBe("#1a73e8");
      expect(response.body.data.invoice_header_text).toBe("Custom Invoice Header");
      expect(mockGetBranding).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockGetBranding.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app).get("/api/v1/standalone/branding").expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should return null data for business without branding", async () => {
      mockGetBranding.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: null });
      });

      const response = await request(app)
        .get("/api/v1/standalone/branding?business_id=business-new")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeNull();
    });
  });

  describe("PUT /branding", () => {
    it("should update branding for a business", async () => {
      const brandingData = {
        business_id: "business-123",
        primary_color: "#ff5722",
        secondary_color: "#ff7043",
        accent_color: "#ffab91",
        invoice_header_text: "Updated Header",
        invoice_footer_text: "Updated Footer",
      };

      const mockUpdated = { id: "branding-123", ...brandingData };
      mockUpdateBranding.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockUpdated });
      });

      const response = await request(app)
        .put("/api/v1/standalone/branding")
        .send(brandingData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.primary_color).toBe("#ff5722");
      expect(mockUpdateBranding).toHaveBeenCalled();
    });

    it("should create branding if it does not exist (upsert)", async () => {
      const brandingData = {
        business_id: "business-new",
        primary_color: "#1a73e8",
        invoice_header_text: "Welcome!",
      };

      const mockCreated = { id: "branding-new", ...brandingData };
      mockUpdateBranding.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .put("/api/v1/standalone/branding")
        .send(brandingData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("branding-new");
    });

    it("should return 400 when business_id is missing", async () => {
      mockUpdateBranding.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app)
        .put("/api/v1/standalone/branding")
        .send({ primary_color: "#ff5722" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /branding/logo", () => {
    it("should upload logo successfully", async () => {
      const mockBrandingWithLogo = {
        id: "branding-123",
        business_id: "business-123",
        logo_url: "https://s3.amazonaws.com/logos/new-logo.png",
      };
      mockUploadLogo.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockBrandingWithLogo });
      });

      const response = await request(app)
        .post("/api/v1/standalone/branding/logo")
        .send({ business_id: "business-123" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.logo_url).toBeDefined();
      expect(mockUploadLogo).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockUploadLogo.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app).post("/api/v1/standalone/branding/logo").expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should return 400 when no file is uploaded", async () => {
      mockUploadLogo.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "Logo file is required" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/branding/logo")
        .send({ business_id: "business-123" })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("Logo file is required");
    });

    it("should return 400 for invalid file type", async () => {
      mockUploadLogo.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Invalid file type. Allowed: PNG, JPG, SVG, WebP",
        });
      });

      const response = await request(app)
        .post("/api/v1/standalone/branding/logo")
        .send({ business_id: "business-123" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("DELETE /branding/logo", () => {
    it("should remove logo successfully", async () => {
      const mockBrandingWithoutLogo = {
        id: "branding-123",
        business_id: "business-123",
        logo_url: null,
      };
      mockRemoveLogo.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockBrandingWithoutLogo });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/branding/logo")
        .send({ business_id: "business-123" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.logo_url).toBeNull();
      expect(mockRemoveLogo).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockRemoveLogo.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app).delete("/api/v1/standalone/branding/logo").expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("GET /branding/payment-settings", () => {
    it("should get payment settings for a business", async () => {
      const mockPaymentSettings = {
        id: "payment-settings-123",
        stripe_enabled: true,
        stripe_publishable_key: "pk_test_xxx",
        has_stripe_secret: true,
        paypal_enabled: false,
        paypal_client_id: null,
        has_paypal_secret: false,
        paypal_mode: "sandbox",
        bank_transfer_enabled: true,
        payment_link_expiry_hours: 48,
      };
      mockGetPaymentSettings.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockPaymentSettings });
      });

      const response = await request(app)
        .get("/api/v1/standalone/branding/payment-settings?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.stripe_enabled).toBe(true);
      expect(response.body.data.has_stripe_secret).toBe(true);
      expect(mockGetPaymentSettings).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockGetPaymentSettings.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app)
        .get("/api/v1/standalone/branding/payment-settings")
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PUT /branding/payment-settings", () => {
    it("should update payment settings", async () => {
      const settingsData = {
        business_id: "business-123",
        stripe_enabled: true,
        stripe_publishable_key: "pk_test_new",
        stripe_secret_key: "sk_test_new",
        paypal_enabled: false,
        bank_transfer_enabled: true,
        payment_link_expiry_hours: 72,
      };

      const mockUpdated = {
        id: "payment-settings-123",
        stripe_enabled: true,
        stripe_publishable_key: "pk_test_new",
        has_stripe_secret: true,
        paypal_enabled: false,
        paypal_client_id: null,
        has_paypal_secret: false,
        paypal_mode: "sandbox",
        bank_transfer_enabled: true,
        payment_link_expiry_hours: 72,
      };
      mockUpdatePaymentSettings.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockUpdated });
      });

      const response = await request(app)
        .put("/api/v1/standalone/branding/payment-settings")
        .send(settingsData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.stripe_enabled).toBe(true);
      expect(response.body.data.payment_link_expiry_hours).toBe(72);
      expect(mockUpdatePaymentSettings).toHaveBeenCalled();
    });

    it("should enable PayPal payments", async () => {
      const settingsData = {
        business_id: "business-123",
        paypal_enabled: true,
        paypal_client_id: "AYxxxxxxxx",
        paypal_secret: "EGxxxxxxxx",
        paypal_mode: "sandbox",
      };

      const mockUpdated = {
        id: "payment-settings-123",
        paypal_enabled: true,
        paypal_client_id: "AYxxxxxxxx",
        has_paypal_secret: true,
        paypal_mode: "sandbox",
      };
      mockUpdatePaymentSettings.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockUpdated });
      });

      const response = await request(app)
        .put("/api/v1/standalone/branding/payment-settings")
        .send(settingsData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.paypal_enabled).toBe(true);
      expect(response.body.data.has_paypal_secret).toBe(true);
    });

    it("should return 400 when business_id is missing", async () => {
      mockUpdatePaymentSettings.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app)
        .put("/api/v1/standalone/branding/payment-settings")
        .send({ stripe_enabled: true })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetBranding.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: null,
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/branding?business_id=business-123")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/standalone/branding").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  describe("Query Parameters", () => {
    it("should pass business_id correctly to controller", async () => {
      mockGetBranding.mockImplementation((req: any, res: any) => {
        res.json({ success: true, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/branding?business_id=test-business-id")
        .expect(200);

      expect(response.body.query.business_id).toBe("test-business-id");
    });
  });
});
