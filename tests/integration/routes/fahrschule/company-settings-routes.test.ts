/**
 * Company Settings Routes Integration Tests
 *
 * Tests the company settings API endpoints for:
 * - Get and update company settings
 * - Logo/favicon upload and delete
 * - Role-based access control (Admin/SuperAdmin/Owner)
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

// Mock validateExactFields
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn(() => (req: any, res: any, next: any) => next()),
  })
);

// Mock company settings controller
const mockGetCompanySettings = jest.fn();
const mockUpdateCompanySettings = jest.fn();
const mockUploadLogo = jest.fn();
const mockDeleteLogo = jest.fn();
const mockUploadFavicon = jest.fn();
const mockDeleteFavicon = jest.fn();
const mockGetCancellationPolicy = jest.fn();
const mockUpdateCancellationPolicy = jest.fn();

jest.unstable_mockModule("../../../../src/controllers/fahrschule/companySettingsController.js", () => ({
  __esModule: true,
  getCompanySettings: mockGetCompanySettings,
  updateCompanySettings: mockUpdateCompanySettings,
  uploadLogo: mockUploadLogo,
  deleteLogo: mockDeleteLogo,
  uploadFavicon: mockUploadFavicon,
  deleteFavicon: mockDeleteFavicon,
  getCancellationPolicy: mockGetCancellationPolicy,
  updateCancellationPolicy: mockUpdateCancellationPolicy,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/companySettingsMiddleware.js",
  () => ({
    __esModule: true,
    updateCompanySettingsValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateCancellationPolicyValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Track middleware calls
let authenticatedAccount: any = null;
let hasRequiredRole = true;

// Mock authentication middleware
jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    if (!authenticatedAccount) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    req.account = authenticatedAccount;
    next();
  }),
  requireRoles: jest.fn(
    (allowedRoles: string[]) =>
      (req: any, res: any, next: any) => {
        if (!hasRequiredRole) {
          return res.status(403).json({
            success: false,
            message: "Insufficient permissions",
            required: allowedRoles,
          });
        }
        next();
      }
  ),
}));

// Import after mocks
let companySettingsRouter: any;

describe("Company Settings Routes Integration Tests", () => {
  let app: express.Application;

  const mockSettings = {
    id: "settings-1",
    company_name: "Test Fahrschule",
    company_email: "info@test-fahrschule.de",
    company_phone_1: "+49 123 456789",
    address: "Musterstraße 1",
    city: "Berlin",
    postcode: "12345",
    country: "Deutschland",
    tax_id: "DE123456789",
    logo_url: "https://example.com/logo.png",
    favicon_url: "https://example.com/favicon.ico",
    primary_color: "#007bff",
    secondary_color: "#6c757d",
    default_student_credit_limit: 500,
  };

  beforeAll(async () => {
    companySettingsRouter = await import(
      "../../../../src/routes/fahrschule/companySettingsRoutes.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset authentication state - default to admin
    authenticatedAccount = {
      id: "admin-account-id",
      entity_type: "ADMIN",
      entity_id: "admin-1",
      fahrschule_id: "test-fahrschule-id",
      role: "ADMIN",
    };
    hasRequiredRole = true;

    // Set up express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/company-settings", companySettingsRouter.default);

    // Set up default mock implementations
    setupDefaultMocks();
  });

  function setupDefaultMocks() {
    mockGetCompanySettings.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, data: mockSettings })
    );
    mockUpdateCompanySettings.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, data: { ...mockSettings, ...req.body } })
    );
    mockUploadLogo.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, message: "Logo uploaded", data: { logo_url: "https://example.com/new-logo.png" } })
    );
    mockDeleteLogo.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, message: "Logo deleted" })
    );
    mockUploadFavicon.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, message: "Favicon uploaded", data: { favicon_url: "https://example.com/new-favicon.ico" } })
    );
    mockDeleteFavicon.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, message: "Favicon deleted" })
    );
  }

  // ==========================================================================
  // GET /company-settings
  // ==========================================================================

  describe("GET /company-settings", () => {
    it("should return company settings with 200 status", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/company-settings")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.company_name).toBe("Test Fahrschule");
      expect(mockGetCompanySettings).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app).get("/api/v1/fahrschule/company-settings").expect(401);
    });

    it("should allow any authenticated user to view settings", async () => {
      // Student should be able to view settings
      authenticatedAccount = {
        id: "student-account-id",
        entity_type: "STUDENT",
        entity_id: "student-1",
        fahrschule_id: "test-fahrschule-id",
        role: "STUDENT",
      };

      await request(app).get("/api/v1/fahrschule/company-settings").expect(200);
    });
  });

  // ==========================================================================
  // PUT /company-settings
  // ==========================================================================

  describe("PUT /company-settings", () => {
    const updatePayload = {
      company_name: "Updated Fahrschule",
      company_email: "new@test-fahrschule.de",
      primary_color: "#ff0000",
    };

    it("should update company settings with 200 status", async () => {
      const response = await request(app)
        .put("/api/v1/fahrschule/company-settings")
        .send(updatePayload)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockUpdateCompanySettings).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app)
        .put("/api/v1/fahrschule/company-settings")
        .send(updatePayload)
        .expect(401);
    });

    it("should return 403 when user is not Admin/Owner", async () => {
      hasRequiredRole = false;

      await request(app)
        .put("/api/v1/fahrschule/company-settings")
        .send(updatePayload)
        .expect(403);
    });

    it("should allow Owner to update settings", async () => {
      authenticatedAccount = {
        id: "owner-account-id",
        entity_type: "OWNER",
        entity_id: "owner-1",
        fahrschule_id: "test-fahrschule-id",
        role: "OWNER",
      };

      await request(app)
        .put("/api/v1/fahrschule/company-settings")
        .send(updatePayload)
        .expect(200);
    });

    it("should update opening hours", async () => {
      const hoursPayload = {
        monday_is_open: true,
        monday_open_time: "08:00",
        monday_close_time: "18:00",
      };

      await request(app)
        .put("/api/v1/fahrschule/company-settings")
        .send(hoursPayload)
        .expect(200);
    });

    it("should update banking details", async () => {
      const bankPayload = {
        bank_name: "Deutsche Bank",
        bank_iban: "DE89370400440532013000",
        bank_bic: "COBADEFFXXX",
        bank_account_holder: "Test Fahrschule GmbH",
      };

      await request(app)
        .put("/api/v1/fahrschule/company-settings")
        .send(bankPayload)
        .expect(200);
    });
  });

  // ==========================================================================
  // POST /company-settings/logo
  // ==========================================================================

  describe("POST /company-settings/logo", () => {
    it("should upload logo with 200 status", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/company-settings/logo")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockUploadLogo).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app).post("/api/v1/fahrschule/company-settings/logo").expect(401);
    });

    it("should return 403 when user lacks role", async () => {
      hasRequiredRole = false;

      await request(app).post("/api/v1/fahrschule/company-settings/logo").expect(403);
    });
  });

  // ==========================================================================
  // DELETE /company-settings/logo
  // ==========================================================================

  describe("DELETE /company-settings/logo", () => {
    it("should delete logo with 200 status", async () => {
      const response = await request(app)
        .delete("/api/v1/fahrschule/company-settings/logo")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteLogo).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app).delete("/api/v1/fahrschule/company-settings/logo").expect(401);
    });

    it("should return 403 when user lacks role", async () => {
      hasRequiredRole = false;

      await request(app).delete("/api/v1/fahrschule/company-settings/logo").expect(403);
    });
  });

  // ==========================================================================
  // POST /company-settings/favicon
  // ==========================================================================

  describe("POST /company-settings/favicon", () => {
    it("should upload favicon with 200 status", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/company-settings/favicon")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockUploadFavicon).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app).post("/api/v1/fahrschule/company-settings/favicon").expect(401);
    });

    it("should return 403 when user lacks role", async () => {
      hasRequiredRole = false;

      await request(app).post("/api/v1/fahrschule/company-settings/favicon").expect(403);
    });
  });

  // ==========================================================================
  // DELETE /company-settings/favicon
  // ==========================================================================

  describe("DELETE /company-settings/favicon", () => {
    it("should delete favicon with 200 status", async () => {
      const response = await request(app)
        .delete("/api/v1/fahrschule/company-settings/favicon")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteFavicon).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app).delete("/api/v1/fahrschule/company-settings/favicon").expect(401);
    });

    it("should return 403 when user lacks role", async () => {
      hasRequiredRole = false;

      await request(app).delete("/api/v1/fahrschule/company-settings/favicon").expect(403);
    });
  });
});
